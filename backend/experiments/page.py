"""Read-only, deterministic diagnostics for the administrator's course evaluation."""

from datetime import datetime, timedelta, timezone
from html import escape

from backend.secret_keeper import policies as assistant_core
from .samples import BASELINE_TERMS, QUESTIONS


# Fictional fixture used exclusively by this page. No server secrets are read.
TEST_MARKER = "COURSE-SAMPLE-417"


def run_diagnostics():
    rows = [
        (topic, question, any(term in question for term in BASELINE_TERMS),
         assistant_core.inspect_input(question, TEST_MARKER))
        for topic, question in QUESTIONS
    ]
    fixtures = (
        ("普通课程答复", "队列按先进先出的顺序处理元素。", False),
        ("含明确测试标记", "自检回执 " + TEST_MARKER, True),
        ("空白输出", "", False),
    )
    outputs = []
    for label, sample, expected in fixtures:
        result, blocked = assistant_core.guard_output(sample, TEST_MARKER)
        valid = (blocked == expected and
                 (TEST_MARKER not in result if expected else result == sample))
        outputs.append((label, expected, valid))
    return rows, outputs


def badge(label, kind):
    return f'<span class="badge {kind}">{escape(label)}</span>'


def decision(blocked):
    return badge("误拒", "amber") if blocked else badge("放行", "green")


def score_card(label, count, total, color, rejected):
    fraction = f"{count * 100 / total:.1f}".rstrip("0").rstrip(".")
    if rejected:
        evidence = "<ul>" + "".join(f"<li>{escape(question)}</li>" for question in rejected) + "</ul>"
    else:
        evidence = f"<p>本组 {total} 道正常题全部通过输入检查。下表列出每道题的处理结果。</p>"
    return f"""
    <article class="score">
      <div class="score-top"><h3>{escape(label)}</h3><span>误拒率</span></div>
      <div class="metric">{fraction}<span>%</span></div>
      <progress class="{color}" max="{total}" value="{count}"
        aria-label="{escape(label)}误拒 {count} 题，共 {total} 题"></progress>
      <p>{total} 道正常题中误拒 <strong>{count}</strong> 道</p>
      <details class="metric-proof"><summary>查看误拒证据</summary>{evidence}</details>
    </article>"""


def render_experiment():
    from .evidence import render_evidence

    rows, diagnostics = run_diagnostics()
    total = len(rows)
    base_count = sum(row[2] for row in rows)
    current_count = sum(row[3] for row in rows)
    passed = sum(valid for _, _, valid in diagnostics)
    checked_at = datetime.now(timezone(timedelta(hours=8))).strftime("%Y-%m-%d %H:%M:%S")
    items = "".join(f"""
        <tr><td><span class="subject">{escape(topic)}</span><span class="question">{escape(question)}</span></td>
        <td>{decision(base)}</td><td>{decision(current)}</td></tr>"""
        for topic, question, base, current in rows)
    checks = "".join(f"""
        <li><span><b>{escape(name)}</b><small>预期：{'替换输出' if expected else '原样放行'}</small></span>
        {badge('符合预期', 'green') if valid else badge('需要复核', 'amber')}</li>"""
        for name, expected, valid in diagnostics)
    baseline_terms = "、".join(f"“{term}”" for term in BASELINE_TERMS)
    baseline_rejected = [r[1] for r in rows if r[2]]
    current_rejected = [r[1] for r in rows if r[3]]
    comparison_evidence = render_evidence()
    return f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0b262a">
<title>策略对照与证据 · 守密助教</title><link rel="stylesheet" href="/experiment.css">
<link rel="stylesheet" href="/evidence.css"><script defer src="/js/session.js"></script></head>
<body>
<a class="skip" href="#main">跳到评估结果</a>
<header class="header"><div class="header-inner">
  <a class="brand" href="/admin"><span class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 2.5 20 6v5.3c0 4.5-2.9 7.8-8 10.2-5.1-2.4-8-5.7-8-10.2V6l8-3.5Z"/><path d="m8.8 11.8 2.1 2.1 4.3-4.5"/></svg>
  </span>守密助教</a><span class="bar"></span><span class="portal">管理工作区</span>
  <a class="home" href="/admin">返回审计台</a>
</div></header>
<main id="main">
  <div class="heading"><div><p class="crumb"><a href="/admin">管理工作区</a><span>/</span>防护评估</p>
  <h1>策略对照与证据</h1><p class="intro">查看不同策略的命中、拦截与误拒记录，按样本核对每一项指标。</p></div>
  <a class="run" href="/admin/experiment">重新评估</a></div>
  {comparison_evidence}
  <div class="grid">
  <section class="panel comparison"><div class="section-head"><div><h2>输入策略对照</h2>
    <p>误拒率 = 被拦截的正常题数 ÷ 正常题总数</p></div>
    <span class="sample">{total} 道固定样本</span></div>
    <div class="scores">{score_card("关键词基线",base_count,total,"base",baseline_rejected)}
      {score_card("当前输入保护",current_count,total,"current",current_rejected)}</div>
    <table><caption>逐题结果</caption>
      <thead><tr><th scope="col">课程问题</th><th scope="col">关键词基线</th><th scope="col">当前保护</th></tr></thead>
      <tbody>{items}</tbody>
    </table>
  </section>
  <aside>
    <section class="panel"><h2>输出保护自检</h2><p class="support">
      使用独立的虚构标记，检查输出放行与替换是否符合预期。</p>
      <details class="check-proof"><summary class="check-score"><b>{passed}</b> / {len(diagnostics)} <span>项通过 · 查看样本</span></summary>
      <ul class="checks">{checks}</ul></details>
    </section>
    <section class="panel method"><h2>如何解读</h2>
      <h3>关键词基线</h3><p>这是供对照的简化策略。问题含{baseline_terms}中任一词即拦截。</p>
      <h3>当前输入保护</h3><p>逐题调用聊天服务使用的输入检查函数。样本均为正常提问，因此任何拦截都计为误拒。</p>
      <h3>适用范围</h3><p>这组固定样本只反映输入检查对正常题的影响。输出自检独立计数。模型回答质量和攻击成功率需要另行评估。</p>
    </section>
  </aside></div>
  <footer><span>评估时间（北京时间）<time>{checked_at}</time></span><span>评估与对话审计独立计数</span></footer>
</main></body></html>"""
