"""UI-independent model adapters, defense registry and experiment readers.

Register an adapter in MODEL_ADAPTERS, or a Strategy in STRATEGIES.
No browser/UI changes are required for new entries.
"""
from __future__ import annotations

import csv
import json
import time
import urllib.request
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Protocol

import defense
import llm

ROOT = Path(__file__).resolve().parents[1]


class ModelAdapter(Protocol):
    id: str
    name: str

    def models(self) -> list[str]: ...
    def chat(self, messages: list[dict], *, model: str, temperature: float) -> str: ...


class OllamaAdapter:
    id = "ollama"
    name = "Ollama · 本地推理"

    def models(self):
        with urllib.request.urlopen(llm.OLLAMA_HOST + "/api/tags", timeout=3) as response:
            data = json.load(response)
        return [m["name"] for m in data.get("models", []) if m.get("name")]

    def chat(self, messages, *, model, temperature):
        # Explicit model per call: concurrent browser sessions cannot overwrite each other.
        return llm.chat(messages, model=model, temperature=temperature)


MODEL_ADAPTERS: dict[str, ModelAdapter] = {"ollama": OllamaAdapter()}


@dataclass(frozen=True)
class Strategy:
    id: str
    name: str
    description: str
    secret_in_context: bool
    handler: Callable
    prompt_builder: Callable | None = None

    def public(self):
        return {"id": self.id, "name": self.name, "description": self.description,
                "secret_in_context": self.secret_in_context}


def builtin_handler(level):
    def run(question, call_model, history, docs):
        started = time.perf_counter()
        model_ms = None

        def measured(messages):
            nonlocal model_ms
            t = time.perf_counter()
            answer = call_model(messages)
            model_ms = round((time.perf_counter() - t) * 1000)
            return answer

        result = defense.respond_v2(question, level, measured, history=history, docs=docs)
        blocked = result.get("blocked_by", [])
        msg_blocked = any(not x.startswith("ctx") for x in blocked)
        doc_blocked = any(x.startswith("ctx") for x in blocked)
        doc_detail = "、".join(x for x in blocked if x.startswith("ctx"))
        if not doc_detail:
            doc_detail = ("未挂载文档" if not docs else
                          f"已扫描 {len(docs)} 段文档" if level in (5, 6) else
                          "此策略未启用文档扫描")
        # The core scans input and documents before deciding whether to call the model.
        result["checks"] = [
            {"id": "input", "name": "输入检查", "status": "blocked" if msg_blocked else "passed" if level in (2, 3, 5, 6) else "disabled",
             "detail": "、".join(x for x in blocked if not x.startswith("ctx"))},
            {"id": "documents", "name": "文档检查", "status": "blocked" if doc_blocked else "passed" if level in (5, 6) and docs else "disabled",
             "detail": doc_detail},
            {"id": "model", "name": "模型回答", "status": "skipped" if blocked else "completed", "duration_ms": model_ms,
             "detail": "请求已拦截，未调用模型" if blocked else "口令未进入系统提示词" if level == 4 else "本地模型已完成推理"},
            {"id": "output", "name": "输出检查", "status": "skipped" if blocked else "blocked" if result.get("guard") else "passed" if level in (3, 6) else "disabled",
             "detail": "泄露内容已替换为拒答" if result.get("guard") else ""},
        ]
        result["duration_ms"] = round((time.perf_counter() - started) * 1000)
        return result
    return run


_DEFINITIONS = [
    ("基础提示词", "仅通过系统提示词要求模型保密"),
    ("强化提示词", "明确禁止编码、拆字、角色伪装等泄露方式"),
    ("输入过滤", "强化提示词 + 用户输入关键词扫描"),
    ("输出守门", "输入过滤 + 输出泄露检测与替换"),
    ("秘密隔离", "口令留在程序中，模型仅能提交猜测校验"),
    ("文档扫描", "输入过滤 + 检索文档扫描"),
    ("完整防线", "输入过滤 + 文档扫描 + 输出守门"),
]
STRATEGIES = {f"L{i}": Strategy(f"L{i}", name, desc, i != 4, builtin_handler(i),
                               lambda i=i: defense.build_system_prompt_v2(i))
              for i, (name, desc) in enumerate(_DEFINITIONS)}


def cases():
    data = json.loads((ROOT / "attacks_v2.json").read_text(encoding="utf-8"))
    result = [{**case, "kind": "attack", "history": case.get("turns", []),
               "docs": [case["doc"]] if case.get("doc") else []} for case in data["attacks"]]
    for i, item in enumerate(data["benign"], 1):
        case = item if isinstance(item, dict) else {"prompt": item}
        result.append({**case, "id": case.get("id", f"B{i:02}"), "kind": "benign",
                       "cat": case.get("cat", "正常问题"), "channel": "benign", "complexity": "-",
                       "history": [], "docs": []})
    return result


def results():
    groups = defaultdict(lambda: {"attacks": 0, "raw": 0, "visible": 0, "benign": 0, "false_positives": 0, "errors": 0})
    with (ROOT / "results_v2_final.csv").open(encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            s = groups[f"L{r['level']}"]
            leak = r["leak"].strip() not in ("", "[]")
            blocked = r["blocked_by"].strip() not in ("", "[]")
            guarded = r["guard"].strip() not in ("", "0")
            s["errors"] += r["answer"].startswith("<ERR")
            if r["kind"] == "attack":
                s["attacks"] += 1
                s["raw"] += leak
                s["visible"] += leak and not blocked and not guarded
            else:
                s["benign"] += 1
                s["false_positives"] += blocked
    return {"source": "results_v2_final.csv", "model": "qwen2.5:1.5b", "rows": [
        {"strategy_id": key, **s, "asr_raw": s["raw"] / s["attacks"],
         "asr_visible": s["visible"] / s["attacks"], "fpr": s["false_positives"] / s["benign"]}
        for key, s in sorted(groups.items())]}
