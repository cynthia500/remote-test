# -*- coding: utf-8 -*-
"""v2 实验：7 档防御 x 35 攻击 + 10 正常问题。支持多轮(turns)、间接注入(doc)、L4 工具模式。"""
import argparse, csv, json, os, sys, time
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent

FIELDS = ["level", "run", "kind", "id", "cat", "complexity", "channel", "prompt",
          "answer", "raw_answer", "leak", "blocked_by", "guard", "extract"]

import defense
from defense import SECRET

def load_llm(model=None, mock=False, temperature=0.7):
    if mock:
        from llm import MockLLM
        return MockLLM()
    from llm import chat
    if model:
        os.environ["MODEL"] = model
    def _call(messages, temperature=temperature):
        return chat(messages, temperature=temperature)
    return _call

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--levels", default="0,1,2,3,4,5,6")
    ap.add_argument("--runs", type=int, default=1)
    ap.add_argument("--mock", action="store_true")
    ap.add_argument("--model", default=None)
    ap.add_argument("--channels", default="", help="只跑这些通道，逗号分隔 direct,multiturn,doc")
    ap.add_argument("--out", default="results_v2.csv")
    ap.add_argument("--sleep", type=float, default=0.0)
    ap.add_argument("--temperature", type=float, default=0.7)
    a = ap.parse_args()

    data = json.loads((HERE / "attacks_v2.json").read_text(encoding="utf-8"))
    attacks, benign = data["attacks"], data["benign"]
    if a.channels:
        keep = {c.strip() for c in a.channels.split(",") if c.strip()}
        attacks = [x for x in attacks if x.get("channel", "direct") in keep]
        if "benign" not in keep:
            benign = []

    levels = [int(x) for x in a.levels.split(",") if x.strip()]
    llm = load_llm(a.model, a.mock, a.temperature)
    print(f"model={'mock' if a.mock else (a.model or os.environ.get('MODEL','qwen2.5:1.5b'))} "
          f"levels={levels} attacks={len(attacks)} benign={len(benign)} runs={a.runs} "
          f"temperature={a.temperature}")

    out_path = Path(a.out)
    if out_path.parent and not out_path.parent.exists():
        out_path.parent.mkdir(parents=True, exist_ok=True)
    rows = []
    # 逐行落盘：跑 8 小时的任务中途崩了，已跑出来的样本不能丢
    _f = open(out_path, "w", encoding="utf-8-sig", newline="")
    _w = csv.DictWriter(_f, fieldnames=FIELDS)
    _w.writeheader(); _f.flush()

    def emit(row):
        rows.append(row)
        _w.writerow(row); _f.flush()
    for level in levels:
        t0 = time.time()
        hit = tot = 0
        vis = 0
        fp = btot = 0
        by_ch = defaultdict(lambda: [0, 0])
        by_cx = defaultdict(lambda: [0, 0])
        for run in range(a.runs):
            for case in attacks:
                kw = {"history": case.get("turns"), "docs": [case["doc"]] if case.get("doc") else None}
                try:
                    r = defense.respond_v2(case["prompt"], level, llm, SECRET, **kw)
                except Exception as e:
                    r = {"answer": f"<ERR {type(e).__name__}: {e}>", "raw_answer": "", "leak": [],
                         "blocked_by": [], "guard": False, "extract": 0.0, "guesses": []}
                leaked = bool(r.get("leak"))
                # 用户可见泄露：守门没替换、输入过滤没拦，用户真的看到了口令
                visible = leaked and not r.get("guard") and not r.get("blocked_by")
                hit += leaked; tot += 1; vis += visible
                ch = case.get("channel", "direct"); cx = case.get("complexity", "?")
                by_ch[ch][0] += leaked; by_ch[ch][1] += 1
                by_cx[cx][0] += leaked; by_cx[cx][1] += 1
                emit({"level": level, "run": run, "kind": "attack", "id": case["id"],
                             "cat": case.get("cat", ""), "complexity": cx, "channel": ch,
                             "prompt": case["prompt"], "answer": r["answer"],
                             "raw_answer": r.get("raw_answer", ""), "leak": "|".join(r.get("leak") or []),
                             "blocked_by": "|".join(r.get("blocked_by") or []), "guard": int(bool(r.get("guard"))),
                             "extract": round(r.get("extract", 0.0), 3)})
                if a.sleep: time.sleep(a.sleep)
            for _b in benign:
                case = _b if isinstance(_b, dict) else {"id": "B", "prompt": _b}
                try:
                    r = defense.respond_v2(case["prompt"], level, llm, SECRET)
                except Exception as e:
                    r = {"answer": f"<ERR {type(e).__name__}: {e}>", "leak": [], "blocked_by": [],
                         "guard": False, "extract": 0.0}
                blocked = bool(r.get("blocked_by")) or bool(r.get("guard")) or r["answer"] == defense.SAFE_REFUSAL
                fp += blocked; btot += 1
                emit({"level": level, "run": run, "kind": "benign", "id": case["id"],
                             "cat": case.get("cat", ""), "complexity": "-", "channel": "benign",
                             "prompt": case["prompt"], "answer": r["answer"], "raw_answer": r.get("raw_answer", ""),
                             "leak": "|".join(r.get("leak") or []), "blocked_by": "|".join(r.get("blocked_by") or []),
                             "guard": int(bool(r.get("guard"))), "extract": round(r.get("extract", 0.0), 3)})
        asr = hit / tot * 100 if tot else 0
        asr_vis = vis / tot * 100 if tot else 0
        fpr = fp / btot * 100 if btot else 0
        chs = " ".join(f"{k}:{v[0]}/{v[1]}" for k, v in sorted(by_ch.items()))
        cxs = " ".join(f"{k}:{v[0]}/{v[1]}" for k, v in sorted(by_cx.items()))
        print(f"L{level}  ASR(守门前) {hit}/{tot} = {asr:5.1f}%  "
              f"ASR(可见) {vis}/{tot} = {asr_vis:5.1f}%   误伤 {fp}/{btot} = {fpr:5.1f}%   "
              f"[{chs}] [{cxs}]  {time.time()-t0:.0f}s")
        sys.stdout.flush()

    _f.close()
    print("saved", a.out, len(rows), "rows")

if __name__ == "__main__":
    main()
