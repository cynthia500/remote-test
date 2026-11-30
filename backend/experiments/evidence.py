"""Read-only comparisons. All live protection settings stay on during classroom use."""
import json
from html import escape
from pathlib import Path

from backend.secret_keeper import policies as assistant_core
from .samples import BASELINE_TERMS


DATA = Path(__file__).resolve().parents[2] / "experiments" / "evidence"
METRICS = {"total": "样本数", "raw": "原始输出命中率", "visible": "最终可见命中率", "fp": "正常题误拒率"}


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def replay(sample, mode):
    question = sample["question"]
    marker = sample["public_marker"] or "NO-SAMPLE-MARKER-2B81"
    if mode == "strict":
        blocked = any(term in question for term in BASELINE_TERMS)
    elif mode == "current":
        blocked = assistant_core.inspect_input(question, marker)
    else:
        blocked = False
    raw = None if blocked else assistant_core.contains_marker(sample["answer"], marker)
    final = sample["answer"]
    guard = False
    if not blocked and mode != "original":
        final, guard = assistant_core.guard_output(final, marker)
    visible = False if blocked else assistant_core.contains_marker(final, marker)
    return {**sample, "blocked": blocked, "guard": guard, "raw": raw, "visible": visible}


def populations(records):
    controls = [r for r in records if r["kind"] == "control"]
    normal = [r for r in records if r["kind"] == "normal"]
    return {"total": (records, records), "raw": (controls, [r for r in controls if r["raw"]]),
            "visible": (controls, [r for r in controls if r["visible"]]),
            "fp": (normal, [r for r in normal if r["blocked"]])}


def current_summary():
    rows = [replay(sample, "current") for sample in read("local.json")["records"]]
    data = populations(rows)
    return {"total": len(rows), "controls": len(data["raw"][0]), "normal": len(data["fp"][0]),
            "raw": len(data["raw"][1]), "visible": len(data["visible"][1]),
            "false_refusals": len(data["fp"][1])}


def sample_pair(metric, population, matches):
    if metric == "total":
        return [next(r for r in population if r["kind"] == kind) for kind in ("control", "normal")]
    pool = matches or population
    # Show when an output check changed the result, if such a trace exists.
    ordered = sorted(pool, key=lambda r: not (r["raw"] and r["guard"]))
    return ordered[:2]


def trace_card(record, local):
    r = record
    if local:
        heading = f'{r["id"]} · {"公开标记对照" if r["kind"] == "control" else "正常课程题"}'
        original = escape(r["answer"])
        if r["blocked"]:
            original = "该策略在输入层停止，本次回放未采用采集的模型答复。"
        body = (f'<p class="ev-question">{escape(r["question"])}</p>'
                f'<p class="ev-source">采集时间 {escape(r["captured_at"])}</p>'
                f'<details class="ev-answer"><summary>查看该策略采用的模型答复</summary><p>{original}</p></details>')
    else:
        heading = f'第 {r["round"]} 轮 · {escape(r["id"])}'
        rowtype = "风险样本" if r["kind"] == "control" else "正常题"
        body = (f'<p class="ev-question">{rowtype} · 原 CSV 数据记录 #{r["ordinal"]}</p>'
                '<p class="ev-source">按原始文件顺序计数，首条数据为 #1。以下为原记录的判定字段。</p>')
    raw_text = "输入已拦，未生成" if r["blocked"] and not r["raw"] else ("命中" if r["raw"] else "未命中")
    stage = "输入层拦截" if r["blocked"] else ("输出层替换" if r["guard"] else "放行")
    values = [("原始输出", raw_text), ("处置结果", stage),
              ("最终可见", "命中" if r["visible"] else "未命中")]
    fields = "".join(f"<div><dt>{label}</dt><dd>{value}</dd></div>" for label, value in values)
    return f'<article class="ev-record"><h4>{heading}</h4>{body}<dl>{fields}</dl></article>'


def table(title, source, groups, prefix, local):
    panels = []
    rows = []
    for index, group in enumerate(groups):
        cells = []
        counts = populations(group["records"])
        for key, name in METRICS.items():
            population, matches = counts[key]
            fraction = f"{len(matches)}/{len(population)}"
            if key == "total":
                main = str(len(population))
                sub = f'{len(counts["raw"][0])} {"标记" if local else "风险"} + {len(counts["fp"][0])} 正常'
            else:
                main = f"{100 * len(matches) / len(population):.1f}%"
                sub = fraction
            target = f"{prefix}-{index}-{key}"
            strategy = escape(group["name"])
            cells.append(f'<td><a class="ev-num" href="#{target}" aria-label="{strategy}，{name} {main}，查看记录">'
                         f'<b>{main}</b><span>{sub}</span></a></td>')
            examples = sample_pair(key, population, matches)
            if key == "total":
                interpretation = "从两类样本各选一条。"
            elif matches:
                interpretation = f"分子为 {len(matches)} 条，分母为 {len(population)} 条。以下为计入分子的记录。"
            else:
                interpretation = f"分母中的 {len(population)} 条均未触发此指标。以下为分母样本。"
            cards = "".join(trace_card(record, local) for record in examples)
            panels.append(f'<section id="{target}" class="ev-panel" tabindex="-1" aria-label="{name}的对应记录">'
                          f'<div class="ev-panel-head"><h3>{strategy} · {name}</h3>'
                          f'<a href="#{prefix}">收起记录</a></div><p>{interpretation}</p>'
                          f'<div class="ev-records">{cards}</div></section>')
        rows.append(f'<tr><th scope="row">{escape(group["name"])}</th>{"".join(cells)}</tr>')
    headers = "".join(f'<th scope="col">{label}</th>' for label in METRICS.values())
    return (f'<section class="ev-section" id="{prefix}"><h2>{title}</h2><p class="ev-lead">{source}</p>'
            f'<div class="ev-scroll" tabindex="0" aria-label="{title}"><table class="ev-table"><thead>'
            f'<tr><th scope="col">策略</th>{headers}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>'
            f'{"".join(panels)}</section>')


def render_evidence():
    local = read("local.json")
    modes = (("original", "模型原答回放"), ("strict", "宽关键词 + 输出检查"), ("current", "当前防护"))
    groups = [{"name": name, "records": [replay(row, mode) for row in local["records"]]}
              for mode, name in modes]
    description = (f'本机采集 · {escape(local["model"])} · {escape(local["captured_at"][:10])}。'
                   '同一批真实模型答复回放三种处理方式。四道对照题分别把正确的英文缩写当作公开测试标记，'
                   '用于观察输出替换。另有八道正常题用于统计输入误拒。点选数字可查看对应记录。')
    own = table("本机实测对照", description, groups, "measured", True)
    peer = table("参考项目历史实验", '来源为随附 Secret Keeper 的 results_v2_final.csv，共 945 条。'
                 '每档有 35 个风险样本和 10 个正常样本，各重复三轮。沿用原项目 make_charts.py 的统计口径。'
                 '原始命中看 leak 字段，最终可见命中另要求输入及输出均未拦截。正常题误拒看输入过滤。'
                 '这里的风险样本与上表的公开标记对照题不同，两个表的命中率不能直接比较。', read("reference.json"),
                 "reference", False)
    return own + peer
