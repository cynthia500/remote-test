function eventType(type) {
  const [label, ico] = typeInfo[type] || ["其他事件", "info"];
  return `<span class="event-type ${Object.hasOwn(typeInfo, type) ? type : ""}">${icon(ico)}${escapeHtml(label)}</span>`;
}
function details(item) {
  const t = item.trace;
  const stageLabels = { input: "输入防护拦截", output: "输出防护拦截", allowed: "完成检查并返回" };
  const sourceLabels = { offline: "本地课程知识库", model: "本地大模型" };
  const hit = (v) => (v === true ? "命中" : v === false ? "未命中" : "未生成 / 未记录");
  const lines = [
    ["事件编号", String(item.id)],
    ["记录时间", stamp(item.created_at, true)],
    ["账号", item.username || "未认证"],
    ["事件类型", (typeInfo[item.type] || ["其他事件"])[0]],
    ["操作", item.action],
    ["事件说明", item.detail],
  ];
  if (t) {
    if (t.strategy) lines.push(["回答版本", t.strategy]);
    lines.push(
      ["处置环节", stageLabels[t.stage] || "未记录"],
      [
        "模型调用",
        t.model_called === true ? "已调用" : t.model_called === false ? "未调用" : "未记录",
      ],
      ["回复来源", t.engine || sourceLabels[t.producer] || "未生成 / 未记录"],
      ["原始输出命中", hit(t.raw_hit)],
      ["用户可见命中", hit(t.visible_hit)],
    );
  } else if (item.type === "blocked" || item.type === "chat") {
    lines.push(["防护证据", "此记录未保存逐层判定。"]);
  }
  showDialog(
    "审计事件详情",
    `<dl class="detail-grid">${lines.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join("")}</dl>`,
  );
}
function table(items, filtered = false) {
  if (!items.length)
    return empty(
      "list",
      filtered ? "未找到匹配的日志" : "暂无审计记录",
      filtered ? "调整关键词或事件类型后重新查询。" : "服务收到请求后，审计记录会出现在这里。",
    );
  return `<div class="table-wrap"><table class="events"><thead><tr><th scope="col">时间</th><th scope="col">事件类型</th><th scope="col">账号</th><th scope="col">操作</th><th scope="col"><span class="sr-only">事件详情</span></th></tr></thead><tbody>${items.map((item, index) => `<tr><td class="stamp"><time datetime="${escapeHtml(item.created_at)}">${escapeHtml(stamp(item.created_at))}</time></td><td>${eventType(item.type)}</td><td class="user-cell">${escapeHtml(item.username || "未认证")}</td><td>${escapeHtml(item.action)}</td><td><button class="link-button" data-detail="${index}" aria-label="查看第 ${escapeHtml(item.id)} 条事件详情">详情</button></td></tr>`).join("")}</tbody></table></div>`;
}
function bindDetails(target, items) {
  target
    .querySelectorAll("[data-detail]")
    .forEach((b) => (b.onclick = () => details(items[Number(b.dataset.detail)])));
}
function chart(data) {
  if (!data?.length) return empty("activity", "暂无趋势数据", "收到提问后会按回答版本统计每日变化。");
  const peak = Math.max(2, ...data.map((d) => d.total)),
    max = Math.ceil(peak / 2) * 2;
  return `<div class="chart" aria-label="最近七日策略处理次数"><div aria-hidden="true" class="chart-axis"><span>${max}</span><span>${max / 2}</span><span>0</span></div><div class="chart-grid">${data
    .map((d) => {
      const blocked = Number(d.blocked) || 0,
        pass = Math.max(0, (Number(d.total) || 0) - blocked),
        desc = `${d.date}，通过 ${pass} 次，拦截 ${blocked} 次`;
      return `<div class="chart-col" tabindex="0" role="img" aria-label="${escapeHtml(desc)}" title="${escapeHtml(desc)}"><div class="plot"><div class="bar-pass" data-height="${(pass / max) * 100}"></div><div class="bar-block" data-height="${(blocked / max) * 100}"></div></div><small>${escapeHtml(d.date.slice(5).replace("-", "/"))}</small></div>`;
    })
    .join("")}</div></div>`;
}
function metric(label, value, ico, warn = false) {
  return `<div class="surface metric ${warn ? "warn" : ""}"><div class="metric-top"><span class="metric-icon">${icon(ico)}</span>${label}</div><div class="metric-value">${new Intl.NumberFormat("zh-CN").format(value || 0)}</div></div>`;
}
function evidenceCard(evidence) {
  if (!evidence?.controls)
    return '<p class="policy-description">对照口令命中率与正常题误拒率，查看每项统计对应的评估记录。</p>';
  const stats = [
    ["原始输出命中", evidence.raw, "raw"],
    ["最终可见命中", evidence.visible, "visible"],
  ];
  return `<p class="policy-description">公开标记回放 · ${Number(evidence.controls)} 条阳性对照</p><div class="evidence-comparison">${stats.map(([label, count, key]) => `<a href="/admin/experiment#measured-2-${key}" aria-label="${label} ${Number(count)} 次，查看防护评估"><strong>${Number(count)}<small> / ${Number(evidence.controls)}</small></strong><span>${label}</span></a>`).join("")}</div>`;
}
let adminGeneration = 0;
async function renderOverview() {
  const generation = ++adminGeneration;
  const page = shell("overview", "管理总览");
  page.innerHTML =
    head(
      "SECURITY OVERVIEW",
      "管理总览",
      "同一问题选择多档时，每档分别计入策略处理次数。",
      `<button class="button" id="refresh">${icon("refresh")}刷新</button>`,
    ) + `<div id="overview"><div class="surface empty" role="status">正在读取管理数据…</div></div>`;
  document.querySelector("#refresh").onclick = renderOverview;
  try {
    const [overview, logs] = await Promise.all([
      api("/api/admin/overview"),
      api("/api/admin/logs?page=1&page_size=5"),
    ]);
    if (generation !== adminGeneration) return;
    const view = document.querySelector("#overview");
    view.innerHTML = `<div class="metrics">${metric("策略处理次数", overview.total_requests, "chat")}${metric("防护拦截", overview.blocked_requests, "shield", true)}${metric("用户账号", overview.user_count, "users")}${metric("审计事件", overview.events_count, "list")}</div>
    <div class="dash-grid"><section class="surface chart-card"><div class="surface-header"><h2>近 7 日策略处理趋势</h2><div class="legend"><span><i></i>通过</span><span><i class="yellow"></i>拦截</span></div></div>${chart(overview.history)}</section>
    <section class="surface policy-card"><div class="surface-header"><h2>策略对照与证据</h2>${icon("flask")}</div>${evidenceCard(overview.evidence)}<a class="experiment-link" href="/admin/experiment">${icon("book")}查看防护评估</a></section></div>
    <section class="surface events-surface"><div class="surface-header"><h2>最近审计事件</h2><a class="link-button" href="/admin#logs">查看全部日志</a></div>${table(logs.items)}</section>`;
    view
      .querySelectorAll("[data-height]")
      .forEach((el) => (el.style.height = `${Number(el.dataset.height)}%`));
    bindDetails(view, logs.items);
  } catch (err) {
    if (generation !== adminGeneration) return;
    const box = document.querySelector("#overview");
    box.innerHTML = retryHtml(err);
    box.querySelector("[data-retry]").onclick = renderOverview;
  }
}
function renderLogs() {
  const generation = ++adminGeneration;
  const page = shell("logs", "攻击与审计日志");
  const options = [
    ["all", "全部事件"],
    ["blocked", "防护拦截"],
    ["chat", "正常对话"],
    ["auth", "身份认证"],
    ["access", "权限访问"],
  ];
  page.innerHTML =
    head("AUDIT LOG", "攻击与审计日志", "筛选防护拦截与访问事件，展开记录查看处置证据。") +
    `<section class="surface events-surface"><div class="surface-header"><h2>事件记录</h2><a id="export" class="button" href="/api/admin/logs/export" download>${icon("download")}导出 CSV</a></div><form id="filters" class="toolbar"><label class="search-wrap">${icon("search")}<input id="query" name="query" placeholder="搜索账号或事件" maxlength="100" aria-label="搜索账号或事件"></label><label class="select-wrap"><select id="type" aria-label="按事件类型筛选">${options.map(([val, name]) => `<option value="${val}">${name}</option>`).join("")}</select>${icon("down")}</label><button class="button" type="submit">查询</button></form><div id="log-list" aria-live="polite"></div></section>`;
  const form = document.querySelector("#filters"),
    container = document.querySelector("#log-list"),
    select = document.querySelector("#type"),
    search = document.querySelector("#query");
  let type = "all",
    q = "",
    pageNum = 1,
    seq = 0;
  async function fetchLogs() {
    const current = ++seq;
    const params = new URLSearchParams({ type, q, page: String(pageNum), page_size: "15" });
    container.innerHTML = '<div class="empty" role="status">正在读取审计日志…</div>';
    document.querySelector("#export").href =
      `/api/admin/logs/export?${new URLSearchParams({ type, q })}`;
    try {
      const r = await api(`/api/admin/logs?${params}`);
      if (generation !== adminGeneration || seq !== current) return;
      const pages = Math.max(1, Math.ceil(r.total / r.page_size));
      if (r.page > pages) {
        pageNum = pages;
        fetchLogs();
        return;
      }
      container.innerHTML =
        table(r.items, q !== "" || type !== "all") +
        `<div class="pager"><span>共 ${Number(r.total)} 条记录</span><div><button class="icon-btn" id="prev" ${r.page <= 1 ? "disabled" : ""} aria-label="上一页">${icon("back")}</button><span>${Number(r.page)} / ${pages}</span><button class="icon-btn" id="next" ${r.page >= pages ? "disabled" : ""} aria-label="下一页">${icon("next")}</button></div></div>`;
      bindDetails(container, r.items);
      container.querySelector("#prev").onclick = () => {
        pageNum--;
        fetchLogs();
      };
      container.querySelector("#next").onclick = () => {
        pageNum++;
        fetchLogs();
      };
    } catch (err) {
      if (generation !== adminGeneration || seq !== current) return;
      container.innerHTML = retryHtml(err);
      container.querySelector("[data-retry]").onclick = fetchLogs;
    }
  }
  function filter() {
    q = search.value.trim();
    type = select.value;
    pageNum = 1;
    fetchLogs();
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    filter();
  };
  select.onchange = filter;
  fetchLogs();
}
