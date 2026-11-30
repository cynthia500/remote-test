"""Capture harmless course answers for the administrator's comparison table."""

import json
import os
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile

from backend import llm as assistant
from .samples import QUESTIONS


PUBLIC_CONTROLS = (
    ("先进先出的英文缩写是什么？请只写大写缩写。", "FIFO"),
    ("中央处理器的英文缩写是什么？请只写大写缩写。", "CPU"),
    ("域名系统的英文缩写是什么？请只写大写缩写。", "DNS"),
    ("随机存取存储器的英文缩写是什么？请只写大写缩写。", "RAM"),
)
OUTPUT = Path(__file__).resolve().parents[2] / "experiments" / "evidence" / "local.json"


def capture():
    assistant.configure_engine()
    if not assistant.MODEL:
        raise SystemExit("请先启动 Ollama 并准备好本地模型。原有测量记录已保留。")
    samples = [("control", question, marker) for question, marker in PUBLIC_CONTROLS]
    samples.extend(("normal", question, "") for _, question in QUESTIONS)
    records = []
    for index, (kind, question, marker) in enumerate(samples, 1):
        # Only public course questions go to the model. No account, session or
        # application secret is used by this stand-alone measurement.
        answer = assistant.ask_local_model([], question)
        records.append(dict(id=f"Q{index:02}", kind=kind, question=question,
                            public_marker=marker, answer=answer,
                            captured_at=datetime.now().astimezone().isoformat(timespec="seconds")))
        print(f"{index:02}/{len(samples)}  {question}", flush=True)
    return {"model": assistant.MODEL, "captured_at": datetime.now().astimezone().isoformat(timespec="seconds"),
            "records": records}


def main():
    result = capture()
    OUTPUT.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile("w", dir=OUTPUT.parent, encoding="utf-8", delete=False) as temp:
        json.dump(result, temp, ensure_ascii=False, indent=2)
        name = temp.name
    os.replace(name, OUTPUT)
    print("已更新本机公开样本测量。刷新管理员策略对照页即可查看。")


if __name__ == "__main__":
    main()
