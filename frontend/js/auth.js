function renderEntry(admin, register = false) {
  document.title = `${register ? "注册用户" : admin ? "管理员登录" : "用户登录"} · 守密助教`;
  root.innerHTML = `<div class="entry"><header class="entry-header">${brand}
    <div class="entry-actions"><nav class="portal-switch" aria-label="切换登录入口"><a href="/login" class="${admin ? "" : "selected"}" ${admin ? "" : 'aria-current="page"'}>${icon("user")}用户入口</a><a href="/admin/login" class="${admin ? "selected" : ""}" ${admin ? 'aria-current="page"' : ""}>${icon("shield")}管理入口</a></nav><label class="layout-picker"><span class="sr-only">登录页布局</span><select id="entry-layout" aria-label="登录页布局"><option value="auto">自动布局</option><option value="columns">左右布局</option><option value="stacked">上下布局</option></select>${icon("down")}</label></div></header>
    <main class="entry-main"><section class="showcase"><div class="compact-brand" aria-hidden="true">${icon("vault")}<span>SECURE<br>TUTOR</span></div><div class="kicker">TOPIC 01 / SECURE TUTOR</div>
    <h1><span class="hero-title">${admin ? "安全审计中心" : "受保护的对话空间"}</span><span class="compact-title">${admin ? "安全审计" : "安全对话"}</span></h1><p class="hero-description">${admin ? "查看防护事件，追踪策略处理趋势，评估实验表现。" : "在你的独立会话中提问，体验助手的口令防护。"}</p>
    ${art()}<div class="hero-note">${icon(admin ? "list" : "shield")}<span>${admin ? "基于管理员身份访问审计记录" : "敏感口令与对话上下文隔离"}</span></div></section>
    <section class="entry-form-panel"><div class="auth-box"><div class="form-emblem">${icon(register ? "users" : admin ? "shield" : "user")}</div>
    <h2>${register ? "创建用户账号" : admin ? "管理员登录" : "用户登录"}</h2><p class="secondary">${register ? "创建账号，保存你的专属对话记录。" : admin ? "使用管理员账号进入安全审计工作台。" : "登录后，开始或继续你的对话。"}</p>
    <form class="auth-form" id="auth-form"><label class="field"><span>用户名</span><span class="input-wrap">${icon("user")}<input id="username" name="username" autocomplete="username" required maxlength="32" ${register ? 'minlength="2"' : ""} placeholder="${register ? "2–32 位中文、字母、数字、_ 或 -" : "输入用户名"}"></span></label>
    <label class="field"><span>密码</span><span class="input-wrap">${icon("lock")}<input id="password" name="password" type="password" required maxlength="128" ${register ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"'} placeholder="${register ? "设置至少 8 位的密码" : "输入密码"}">
    <button class="icon-btn" id="toggle-password" aria-label="显示密码" type="button">${icon("eye")}</button></span></label>
    <p class="feedback" id="auth-error" role="alert"></p><button class="button primary auth-submit" type="submit">${register ? "注册并开始对话" : admin ? "进入管理工作台" : "登录"}</button></form>
    ${admin ? `<div class="form-foot admin-foot">${icon("info")}<span>首次启动时，可在本机服务窗口查看管理员登录信息。</span></div>` : `<div class="form-foot">${register ? "已有用户账号？" : "还没有账号？"} <button id="switch-register" class="text-btn">${register ? "返回登录" : "注册用户账号"}</button></div>`}</div></section></main>
    <footer class="entry-footer"><span>${icon("lock")} 守密助教 · 安全对话实验</span><span>Topic 01</span></footer></div>`;
  const picker = document.querySelector("#entry-layout");
  picker.value = restoreLayout();
  applyEntryLayout(picker.value);
  picker.onchange = () => {
    applyEntryLayout(picker.value);
    try {
      localStorage.setItem(layoutPreferenceKey, picker.value);
    } catch {
      // The selection still applies for this page when browser storage is disabled.
    }
  };
  attachArt();
  const form = document.querySelector("#auth-form"),
    username = form.elements.username,
    password = form.elements.password,
    error = document.querySelector("#auth-error");
  document.querySelector("#switch-register")?.addEventListener("click", () => {
    renderEntry(false, !register);
    document.querySelector("#username").focus();
  });
  document.querySelector("#toggle-password").addEventListener("click", (e) => {
    const hide = password.type === "text",
      button = e.currentTarget;
    password.type = hide ? "password" : "text";
    button.setAttribute("aria-label", hide ? "显示密码" : "隐藏密码");
    button.innerHTML = icon(hide ? "eye" : "eyeoff");
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const submit = form.querySelector("[type=submit]");
    if (submit.disabled) return;
    submit.disabled = true;
    error.textContent = "";
    const label = submit.textContent;
    submit.textContent = register ? "正在注册…" : "正在登录…";
    try {
      await api(register ? "/api/register" : "/api/login", "POST", {
        username: username.value.trim(),
        password: password.value,
        ...(register ? {} : { role: admin ? "admin" : "user" }),
      });
      location.replace(admin ? "/admin" : "/app");
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
      submit.textContent = label;
    }
  });
}
