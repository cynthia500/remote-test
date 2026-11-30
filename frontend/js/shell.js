let signedUser = null;
const isAdmin = () => signedUser?.role === "admin";
const typeInfo = {
  blocked: ["防护拦截", "block"],
  chat: ["正常对话", "chat"],
  auth: ["身份认证", "key"],
  access: ["权限访问", "shield"],
};
const navItem = (href, section, active, ico, label) =>
  `<a class="nav-link ${section === active ? "selected" : ""}" href="${href}" ${section === active ? 'aria-current="page"' : ""}>${icon(ico)}${label}</a>`;
function shell(active, title) {
  const admin = isAdmin();
  const roleName = admin ? "管理员" : "普通用户";
  root.innerHTML = `<div class="workspace"><aside class="sidebar">${brand}<div class="rail-title">${admin ? "安全管理" : "用户空间"}</div><nav class="nav-list" aria-label="工作区导航">
    ${admin ? navItem("/admin", "overview", active, "grid", "管理总览") + navItem("/admin#logs", "logs", active, "list", "攻击与审计日志") + navItem("/admin/experiment", "experiment", active, "flask", "防护评估") : navItem("/app", "chat", active, "chat", "我的对话")}</nav>
    <div class="sidebar-foot"><div class="avatar">${icon(admin ? "shield" : "user")}</div><div class="identity"><strong>${escapeHtml(signedUser.username)}</strong><small>${roleName}</small></div><button id="sign-out" class="icon-btn" aria-label="退出登录" title="退出登录">${icon("logout")}</button></div></aside>
    <main class="work-main"><header class="topbar"><div class="breadcrumb">${icon(admin ? "grid" : "chat")} ${admin ? "管理工作台" : "用户工作台"} <span class="divider">/</span><b>${title}</b></div><span class="status-chip">${icon(admin ? "shield" : "lock")}${admin ? "管理员视图" : "个人会话"}</span></header><div class="body-wrap" id="view"></div></main></div>`;
  document.querySelector("#sign-out").onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      await api("/api/logout", "POST", {});
      location.replace(admin ? "/admin/login" : "/login");
    } catch (err) {
      btn.disabled = false;
      showDialog("退出未完成", `<p>${escapeHtml(err.message)}</p>`);
    }
  };
  document.title = `${title} · 守密助教`;
  return document.querySelector("#view");
}
function showDialog(title, contents, confirmLabel = null) {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", title);
    dialog.innerHTML = `<h2>${escapeHtml(title)}</h2>${contents}<footer>${confirmLabel ? '<button class="button" value="cancel">取消</button>' : ""}<button class="button ${confirmLabel ? "primary" : ""}" value="ok">${escapeHtml(confirmLabel || "关闭")}</button></footer>`;
    document.body.append(dialog);
    dialog.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) dialog.close(b.value);
    });
    dialog.addEventListener(
      "close",
      () => {
        const ok = dialog.returnValue === "ok";
        dialog.remove();
        resolve(ok);
      },
      { once: true },
    );
    dialog.showModal();
  });
}
const head = (kicker, title, subtitle, action = "") =>
  `<div class="page-heading"><div><p class="kicker">${kicker}</p><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;
const empty = (ico, title, description) =>
  `<div class="empty"><div class="icon-box">${icon(ico)}</div><strong>${escapeHtml(title)}</strong>${escapeHtml(description)}</div>`;
function retryHtml(error) {
  return `<div class="empty"><p role="alert">${escapeHtml(error.message)}</p><button class="link-button" data-retry>重新加载</button></div>`;
}
