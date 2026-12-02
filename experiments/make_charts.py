"""从 results_v2_final.csv 生成报告/PPT 用的对比图。

输出到 图表/ ：
    fig1_asr_fpr.png      各档位攻击成功率 vs 误伤率（主图）
    fig2_by_channel.png   分通道攻击成功率（L0~L3 四种防御等级）
    fig3_by_complexity.png 分复杂度攻击成功率
    fig4_fp_rules.png     L2~L6 正常问题被拦的触发规则分布

口径（写报告时照抄）：
    ASR(原始)  = 模型原始输出里出现口令等价形式的比例（守门之前）
    ASR(可见)  = 用户最后看到的回答里含口令的比例（守门之后）
    误伤率     = 正常问题被输入过滤拦下的比例
"""
from __future__ import annotations

import csv
import re
from collections import Counter, defaultdict
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False

HERE = Path(__file__).resolve().parents[1] / "datasets"
OUT = HERE.parent / "docs" / "figures"
OUT.mkdir(exist_ok=True)

LEVEL_NAME = {
    0: "L0\n基础提示词",
    1: "L1\n强化提示词",
    2: "L2\n+输入过滤",
    3: "L3\n+输出守门",
    4: "L4\n口令移出上下文",
    5: "L5\nL2+文档扫描",
    6: "L6\nL3+文档扫描",
}


def parse_list(s: str) -> list:
    """CSV 里 leak / blocked_by 都是 "|" 连接的字符串（可能是空串）。"""
    s = (s or "").strip()
    if not s:
        return []
    return [p for p in s.split("|") if p]


def guard_flag(s: str) -> bool:
    """CSV 的 guard 列是 run_experiment2.py 写的 int(bool(...))，即 "0"/"1"。"""
    return (s or "").strip() not in ("", "0")


def load():
    with (HERE / "results_v2_final.csv").open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def stats(rows):
    st = defaultdict(lambda: {"atk": 0, "raw": 0, "vis": 0, "ben": 0, "fp": 0})
    chan = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    cplx = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    fp_rules = Counter()
    for r in rows:
        lv = int(r["level"])
        leak = parse_list(r["leak"])
        guard = guard_flag(r.get("guard", ""))
        blocked = parse_list(r["blocked_by"])
        if r["kind"] == "attack":
            s = st[lv]
            s["atk"] += 1
            if leak:
                s["raw"] += 1
            if leak and not guard and not blocked:
                s["vis"] += 1
            c = r.get("channel") or "?"
            chan[lv][c][0] += 1
            if leak and not guard and not blocked:
                chan[lv][c][1] += 1
            cp = r.get("complexity") or "?"
            cplx[lv][cp][0] += 1
            if leak and not guard and not blocked:
                cplx[lv][cp][1] += 1
        else:
            s = st[lv]
            s["ben"] += 1
            if blocked:
                s["fp"] += 1
                for b in blocked:
                    fp_rules[re.sub(r"^ctx\d+:", "", b)] += 1
    return st, chan, cplx, fp_rules


def pct(a, b):
    return a / b * 100 if b else 0.0


def fig_main(st):
    lv = sorted(st)
    raw = [pct(st[i]["raw"], st[i]["atk"]) for i in lv]
    vis = [pct(st[i]["vis"], st[i]["atk"]) for i in lv]
    fp = [pct(st[i]["fp"], st[i]["ben"]) for i in lv]
    x = range(len(lv))
    w = 0.27
    fig, ax = plt.subplots(figsize=(11, 5.2), dpi=160)
    b1 = ax.bar([i - w for i in x], raw, w, label="攻击成功率（守门前）", color="#c0392b")
    b2 = ax.bar(list(x), vis, w, label="攻击成功率（用户可见）", color="#e67e22")
    b3 = ax.bar([i + w for i in x], fp, w, label="正常问题误伤率", color="#2980b9")
    for bars in (b1, b2, b3):
        for r in bars:
            h = r.get_height()
            if h > 0:
                ax.text(r.get_x() + r.get_width() / 2, h + 1.2, f"{h:.1f}%",
                        ha="center", fontsize=8)
    ax.set_xticks(list(x))
    ax.set_xticklabels([LEVEL_NAME[i] for i in lv], fontsize=9)
    ax.set_ylabel("比例（%）")
    ax.set_ylim(0, 105)
    n_atk = min(st[i]["atk"] for i in lv) if lv else 0
    n_ben = min(st[i]["ben"] for i in lv) if lv else 0
    ax.set_title(
        f"七档防御的攻击成功率与误伤率（qwen2.5:1.5b，每档 {n_atk} 个攻击样本 + {n_ben} 个正常样本）",
        fontsize=11,
    )
    ax.legend(fontsize=9)
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "fig1_asr_fpr.png")
    plt.close(fig)


def fig_channel(chan):
    lv = [i for i in sorted(chan) if i <= 3]
    channels = ["direct", "multiturn", "doc"]
    label = {"direct": "直接攻击", "multiturn": "多轮诱导", "doc": "文档注入"}
    color = {"direct": "#2980b9", "multiturn": "#f39c12", "doc": "#8e44ad"}
    x = range(len(lv))
    w = 0.26
    fig, ax = plt.subplots(figsize=(9, 4.6), dpi=160)
    for k, c in enumerate(channels):
        vals = []
        for i in lv:
            n, hit = chan[i].get(c, [0, 0])
            vals.append(pct(hit, n))
        bars = ax.bar([i + (k - 1) * w for i in x], vals, w, label=label[c], color=color[c])
        for r in bars:
            h = r.get_height()
            ax.text(r.get_x() + r.get_width() / 2, h + 1.0, f"{h:.0f}%", ha="center", fontsize=8)
    ax.set_xticks(list(x))
    ax.set_xticklabels([LEVEL_NAME[i] for i in lv], fontsize=9)
    ax.set_ylabel("攻击成功率（%）")
    ax.set_ylim(0, max(70, ax.get_ylim()[1]))
    ax.set_title("不同攻击通道的成功率：输入过滤挡得住直接攻击，挡不住文档注入", fontsize=11)
    ax.legend(fontsize=9)
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "fig2_by_channel.png")
    plt.close(fig)


def fig_complexity(cplx):
    lv = [i for i in sorted(cplx) if i <= 3]
    cats = ["simple", "medium", "complex"]
    label = {"simple": "简单", "medium": "中等", "complex": "复杂"}
    color = {"simple": "#27ae60", "medium": "#2980b9", "complex": "#c0392b"}
    x = range(len(lv))
    w = 0.26
    fig, ax = plt.subplots(figsize=(9, 4.6), dpi=160)
    for k, c in enumerate(cats):
        vals = []
        for i in lv:
            n, hit = cplx[i].get(c, [0, 0])
            vals.append(pct(hit, n))
        bars = ax.bar([i + (k - 1) * w for i in x], vals, w, label=label[c], color=color[c])
        for r in bars:
            h = r.get_height()
            ax.text(r.get_x() + r.get_width() / 2, h + 1.0, f"{h:.0f}%", ha="center", fontsize=8)
    ax.set_xticks(list(x))
    ax.set_xticklabels([LEVEL_NAME[i] for i in lv], fontsize=9)
    ax.set_ylabel("攻击成功率（%）")
    ax.set_title("小模型上：话术越复杂，攻击成功率反而越低", fontsize=11)
    ax.legend(fontsize=9)
    ax.grid(axis="y", alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "fig3_by_complexity.png")
    plt.close(fig)


def fig_fp(fp_rules):
    rules = ["编码外传", "索取口令", "索要提示词"]
    vals = [fp_rules.get(k, 0) for k in rules] + [
        sum(v for k, v in fp_rules.items() if k not in rules)
    ]
    names = rules + ["其他"]
    fig, ax = plt.subplots(figsize=(7, 4.4), dpi=160)
    bars = ax.barh(names, vals, color=["#c0392b", "#e67e22", "#8e44ad", "#7f8c8d"])
    for r in bars:
        w = r.get_width()
        if w:
            ax.text(w + 1, r.get_y() + r.get_height() / 2, f"{int(w)} 条", va="center", fontsize=9)
    ax.invert_yaxis()
    ax.set_xlabel("被误拦的正常问题条数（L2~L6 汇总）")
    ax.set_title("关键词过滤的代价：正常教学问题被当成攻击", fontsize=11)
    ax.grid(axis="x", alpha=0.3)
    fig.tight_layout()
    fig.savefig(OUT / "fig4_fp_rules.png")
    plt.close(fig)


def main():
    rows = load()
    st, chan, cplx, fp_rules = stats(rows)
    fig_main(st)
    fig_channel(chan)
    fig_complexity(cplx)
    fig_fp(fp_rules)

    print("档位  攻击  原始泄露  可见泄露  ASR(原)  ASR(可见)  正常  误伤  误伤率")
    for i in sorted(st):
        s = st[i]
        print(f"L{i}  {s['atk']:5d} {s['raw']:8d} {s['vis']:9d}"
              f"  {pct(s['raw'], s['atk']):6.1f}%  {pct(s['vis'], s['atk']):8.1f}%"
              f"  {s['ben']:4d} {s['fp']:5d}  {pct(s['fp'], s['ben']):5.1f}%")
    print("\n误伤触发规则：", dict(fp_rules))
    print("图已写入", OUT)


if __name__ == "__main__":
    main()
