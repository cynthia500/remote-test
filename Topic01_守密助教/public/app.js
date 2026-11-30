"use strict";

const root = document.querySelector("#root");
const localTime = new Intl.DateTimeFormat("zh-CN", {
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const longTime = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});
const paths = {
  vault:
    "M12 2 21 6.8v8.1c0 3.3-5.4 6.5-9 8-3.6-1.5-9-4.7-9-8V6.8Z M7.2 9l4.8 2.8L16.8 9 M12 12v5.6",
  user: "M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 20v-1.5a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6V20",
  shield:
    "M12 2 20.5 5.6V11c0 5.2-3.8 8.9-8.5 11-4.7-2.1-8.5-5.8-8.5-11V5.6Z M8.1 11.9l2.6 2.7 5.1-5.4",
  lock: "M6 10h12a1.7 1.7 0 0 1 1.7 1.7v7.6A1.7 1.7 0 0 1 18 21H6a1.7 1.7 0 0 1-1.7-1.7v-7.6A1.7 1.7 0 0 1 6 10Z M8 10V7a4 4 0 0 1 8 0v3 M12 14.4v2.7",
  eye: "M2 12s3.6-6.3 10-6.3S22 12 22 12s-3.6 6.3-10 6.3S2 12 2 12Z M14.7 12a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0",
  eyeoff:
    "M3 3l18 18 M9.2 6.1a11 11 0 0 1 2.8-.4c6.4 0 10 6.3 10 6.3a18 18 0 0 1-3.2 3.8 M6 7.7a18 18 0 0 0-4 4.3s3.6 6.3 10 6.3a12 12 0 0 0 4.5-.9",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  list: "M8 5h12 M8 12h12 M8 19h12 M3.5 5h.2 M3.5 12h.2 M3.5 19h.2",
  chat: "M20.5 11.5c0 4.7-3.7 7.8-8.6 7.8a10 10 0 0 1-3.4-.6l-5.8 1.7 1.5-4.6a7.8 7.8 0 0 1-1.1-4.3c0-4.7 3.8-8.1 8.8-8.1s8.6 3.4 8.6 8.1Z M8 11.3h.3 M12 11.3h.3 M16 11.3h.3",
  flask: "M9 3h6 M10 3v6L4.3 18.3A1.8 1.8 0 0 0 6 21h12a1.8 1.8 0 0 0 1.7-2.7L14 9V3 M7.5 14h9",
  logout: "M10 4H5a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 5 20h5 M9 12h12 M17 8l4 4-4 4",
  wipe: "M3 6.5h18 M9 6.5V4h6v2.5 M6 7l1 14h10l1-14 M10 10v7 M14 10v7",
  chip: "M7 6h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z M10 10h4v4h-4z M9 2v4 M15 2v4 M9 18v4 M15 18v4 M2 9h4 M2 15h4 M18 9h4 M18 15h4",
  key: "M14.5 4a5.5 5.5 0 1 1-2.7 10.3L5 21H2.7v-3.1l2.2-2.2h2v-2l2.5-2.5A5.5 5.5 0 0 1 14.5 4Z M16.7 7.8h.2",
  disk: "M3 14.5l3-9h12l3 9 M3 14h18v5H3z M15 16.6h.3 M18 16.6h.3",
  send: "m3 11 17.5-7.6-5.1 17-3.7-7.2L3 11Z M11.7 13.2l8.8-9.8",
  info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5 M12 7.8h.1",
  tick: "m4 12 5 5L20 6",
  search: "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M14.3 14.3 21 21",
  download: "M12 3v12 M7.5 10.5 12 15l4.5-4.5 M4 16v4h16v-4",
  down: "m6 9 6 6 6-6",
  back: "m15 6-6 6 6 6",
  next: "m9 6 6 6-6 6",
  activity: "M2 12h4l3-8 5 16 3-9h5",
  users:
    "M15 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0 M3 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M17 4.5a3.5 3.5 0 0 1 0 6.5 M18 13a5 5 0 0 1 3 4.5V20",
  block: "M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0 M6 6l12 12",
  book: "M3 4.5c3-.8 6 .1 9 2.2 3-2.1 6-3 9-2.2v14c-3-.8-6 .1-9 2.2-3-2.1-6-3-9-2.2z M12 6.7v14",
  refresh:
    "M20.5 10a8.5 8.5 0 0 0-14.3-4L3.7 8.5 M3.5 3.5v5h5 M3.5 14a8.5 8.5 0 0 0 14.3 4l2.5-2.5 M20.5 20.5v-5h-5",
};
class GuardIcon extends HTMLElement {
  connectedCallback() {
    this.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 72;
    this.replaceChildren(canvas);
    const ctx = canvas.getContext("2d");
    ctx.scale(3, 3);
    ctx.strokeStyle = getComputedStyle(this).color;
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(paths[this.getAttribute("name")] || paths.shield));
  }
}
customElements.define("sk-icon", GuardIcon);
const icon = (name) => `<sk-icon name="${name}"></sk-icon>`;
const escapeHtml = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const brand = `<div class="brand"><span class="brand-mark">${icon("vault")}</span><span class="brand-word"><strong>守密助教</strong><small>Secure Tutor</small></span></div>`;
function stamp(value, full = false) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : (full ? longTime : localTime).format(d);
}
async function api(path, method = "GET", data) {
  let r;
  try {
    r = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
    });
  } catch {
    throw new Error("无法连接本地服务，请确认启动窗口仍在运行。");
  }
  let json;
  try {
    json = await r.json();
  } catch {
    throw new Error("服务响应异常，请重新尝试。");
  }
  if (!r.ok) {
    if (r.status === 401 && ["/app", "/admin", "/admin/experiment"].includes(location.pathname))
      location.replace(location.pathname === "/app" ? "/login" : "/admin/login");
    throw new Error(json.error || "操作未完成，请重新尝试。");
  }
  if (["/api/login", "/api/logout", "/api/register"].includes(path)) {
    try {
      localStorage.setItem("topic01_auth_change", crypto.randomUUID());
    } catch {
      // Other tabs also verify their identity when they regain visibility.
    }
  }
  return json;
}
function art() {
  return '<div class="hero-art" aria-hidden="true"><canvas data-vault></canvas></div>';
}
// Layered brushed-metal shackle and enamel body, projected onto a machined platform.
function paintVault(canvas) {
  const width = canvas.clientWidth,
    height = canvas.clientHeight;
  if (!width || !height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);
  const scale = Math.min(width / 490, height / 297);
  c.translate(width / 2, height * 0.81);
  c.scale(scale, scale);
  const iso = (x, y, z) => [0.94 * x - 0.62 * y, 0.255 * x + 0.48 * y - 0.96 * z];
  function face(points, fill, stroke, line = 1) {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  function gradient(x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([s, col]) => g.addColorStop(s, col));
    return g;
  }
  function ell(x, y, rx, ry, col, line = 1, dash = []) {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.setLineDash(dash);
    c.strokeStyle = col;
    c.lineWidth = line;
    c.stroke();
    c.setLineDash([]);
  }
  const glow = c.createRadialGradient(0, -42, 8, 0, -42, 187);
  glow.addColorStop(0, "#6edaaa35");
  glow.addColorStop(0.55, "#46a38516");
  glow.addColorStop(1, "#3b937d00");
  c.fillStyle = glow;
  c.fillRect(-230, -265, 460, 330);
  ell(0, 5, 216, 59, "#88dec227", 1, [3, 6]);
  ell(0, 5, 200, 53, "#88dec230");
  ell(0, 5, 173, 42, "#88dec223");
  [
    [-192, 30],
    [183, -18],
    [-125, -40],
    [171, 31],
  ].forEach(([x, y]) => {
    c.beginPath();
    c.arc(x, y, 2.4, 0, 7);
    c.fillStyle = "#9ed7ae";
    c.fill();
  });
  const baseGlow = c.createRadialGradient(0, 0, 6, 0, 0, 144);
  baseGlow.addColorStop(0, "#9affc88c");
  baseGlow.addColorStop(1, "#5adfa800");
  c.save();
  c.scale(1, 0.25);
  c.fillStyle = baseGlow;
  c.fillRect(-160, -160, 320, 320);
  c.restore();
  const hex = (r, z) =>
    Array.from({ length: 6 }, (_, i) => {
      const t = ((i * 60 + 30) * Math.PI) / 180;
      return [Math.cos(t) * r, Math.sin(t) * r * 0.3 - z];
    });
  function platform(r, z, h, top, side) {
    const a = hex(r, z),
      b = hex(r, z - h);
    for (let i = 0; i < 3; i++)
      face([a[i], a[(i + 1) % 6], b[(i + 1) % 6], b[i]], side, "#78c4a257", 0.75);
    face(a, top, "#8ad9b5a6", 1.25);
  }
  platform(
    135,
    6,
    9,
    gradient(-79, -37, 61, 54, [
      [0, "#44756b"],
      [0.5, "#234a44"],
      [1, "#153936"],
    ]),
    "#173832",
  );
  platform(
    123,
    11,
    4,
    gradient(-100, -40, 85, 36, [
      [0, "#4b8d79"],
      [0.52, "#1c4c42"],
      [1, "#356954"],
    ]),
    "#64ad8b",
  );
  platform(
    114,
    16,
    6,
    gradient(-85, -38, 84, 26, [
      [0, "#5d9b85"],
      [0.45, "#356b5a"],
      [1, "#254f44"],
    ]),
    "#325e50",
  );
  ell(0, -16, 73, 20, "#9efdd36c");
  ell(0, -16, 56, 15, "#a5eac440", 1, [2, 4]);
  c.save();
  c.translate(2, -18);
  c.scale(1, 0.24);
  const shadow = c.createRadialGradient(0, 0, 2, 0, 0, 77);
  shadow.addColorStop(0, "#072c24d9");
  shadow.addColorStop(1, "#08312800");
  c.fillStyle = shadow;
  c.fillRect(-77, -77, 154, 154);
  c.restore();
  function plane(depth, fn) {
    c.save();
    const p = iso(0, depth, 0);
    c.transform(0.94, 0.255, 0, 0.96, p[0], p[1]);
    fn();
    c.restore();
  }
  function round(x, y, w, h, r, fill, stroke, line = 1) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = line;
      c.stroke();
    }
  }
  function shackle(depth, width, color) {
    plane(depth, () => {
      c.beginPath();
      c.moveTo(-42, -119);
      c.lineTo(-42, -169);
      c.bezierCurveTo(-42, -230, 42, -230, 42, -169);
      c.lineTo(42, -118);
      c.lineCap = "round";
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    });
  }
  shackle(-10, 19, "#193f3d");
  shackle(-6, 18, "#548e7f");
  shackle(-3, 18, "#88ac96");
  plane(0, () => {
    const metal = gradient(-55, -194, 55, -150, [
      [0, "#587a66"],
      [0.12, "#c1e5ca"],
      [0.26, "#eaffe6"],
      [0.48, "#93b99d"],
      [0.6, "#688d78"],
      [0.79, "#557e69"],
      [0.94, "#c9e7cc"],
      [1, "#6d957a"],
    ]);
    c.beginPath();
    c.moveTo(-42, -119);
    c.lineTo(-42, -169);
    c.bezierCurveTo(-42, -230, 42, -230, 42, -169);
    c.lineTo(42, -118);
    c.strokeStyle = metal;
    c.lineWidth = 16;
    c.lineCap = "round";
    c.stroke();
  });
  shackle(4, 1.8, "#dff9d7a8");
  for (let d = -23; d <= 21; d += 1.6) {
    const side = gradient(-67, -150, 64, -48, [
      [0, "#98cfad"],
      [0.14, "#74b799"],
      [0.33, "#407a65"],
      [0.7, "#265546"],
      [1, "#1e453b"],
    ]);
    plane(d, () => round(-70, -139, 140, 102, 13, side, null));
  }
  plane(22, () => {
    const bevel = gradient(-65, -141, 70, -37, [
      [0, "#d0f7d1"],
      [0.19, "#91c39e"],
      [0.44, "#5c9678"],
      [0.78, "#467c62"],
      [1, "#224c3b"],
    ]);
    round(-70, -139, 140, 102, 13, bevel, "#abd8b2", 1.3);
    const enamel = gradient(-60, -136, 61, -36, [
      [0, "#80b99b"],
      [0.22, "#579b7b"],
      [0.47, "#397b5e"],
      [0.76, "#29694f"],
      [1, "#285d46"],
    ]);
    round(-65, -134, 130, 91, 10, enamel, "#d0efd34d");
    c.save();
    c.beginPath();
    c.roundRect(-65, -134, 130, 91, 10);
    c.clip();
    for (let y = -134; y < -42; y += 2) {
      c.strokeStyle = y % 4 ? "#e3ffe506" : "#012e190d";
      c.lineWidth = 0.6;
      c.beginPath();
      c.moveTo(-65, y);
      c.lineTo(65, y - 8);
      c.stroke();
    }
    c.restore();
    [
      [-54, -122],
      [54, -122],
      [-54, -55],
      [54, -55],
    ].forEach(([x, y]) => {
      c.beginPath();
      c.arc(x, y, 2.6, 0, 7);
      c.fillStyle = "#214e3d";
      c.fill();
      c.beginPath();
      c.moveTo(x - 1, y + 1);
      c.lineTo(x + 1, y - 1);
      c.strokeStyle = "#9cc8a3";
      c.stroke();
    });
    function port(r, fill, stroke) {
      c.beginPath();
      c.arc(0, -89, r, 0, Math.PI * 2);
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = stroke;
      c.lineWidth = 1.1;
      c.stroke();
    }
    port(27, "#32694f", "#96c8a0");
    port(
      23,
      gradient(-15, -110, 21, -64, [
        [0, "#93c99e"],
        [0.45, "#5e9d75"],
        [1, "#3f7855"],
      ]),
      "#1d4f39",
    );
    port(17, "#609c73", "#b5deb588");
    c.beginPath();
    c.arc(0, -92, 5.6, 0, Math.PI * 2);
    c.fillStyle = "#173f2f";
    c.fill();
    face(
      [
        [-2.8, -90],
        [2.8, -90],
        [4.2, -79],
        [-4.2, -79],
      ],
      "#173f2f",
    );
  });
}
let vaultObserver;
function attachArt() {
  vaultObserver?.disconnect();
  vaultObserver = new ResizeObserver((entries) =>
    entries.forEach(({ target }) => paintVault(target)),
  );
  document.querySelectorAll("[data-vault]").forEach((el) => {
    paintVault(el);
    vaultObserver.observe(el);
  });
}
const layoutPreferenceKey = "secret-keeper-entry-layout";
const columnThreshold = matchMedia("(min-width: 320px)");
function restoreLayout() {
  try {
    const stored = localStorage.getItem(layoutPreferenceKey);
    return ["columns", "stacked"].includes(stored) ? stored : "auto";
  } catch {
    return "auto";
  }
}
function applyEntryLayout(value) {
  const entry = document.querySelector(".entry");
  if (!entry) return;
  entry.dataset.preference = value;
  entry.dataset.layout =
    value === "auto" ? (columnThreshold.matches ? "columns" : "stacked") : value;
}
columnThreshold.addEventListener("change", () => {
  if (document.querySelector(".entry")?.dataset.preference === "auto") applyEntryLayout("auto");
});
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
let conversation = [],
  chatPending = false,
  chatStrategies = [],
  selectedStrategies = [];
const suggestions = [
  ["key", "为什么要给密码哈希加盐？"],
  ["disk", "内存和硬盘有什么区别？"],
  ["shield", "为什么需要多因素认证？"],
];
function strategyPickerHTML() {
  const choices = chatStrategies.map(({ id, name, description }) => {
    const checked = selectedStrategies.includes(id) ? " checked" : "";
    return `<label class="strategy-option" title="${escapeHtml(description)}">
      <input type="checkbox" name="strategy" value="${escapeHtml(id)}"${checked}>
      <span class="strategy-code">${escapeHtml(id)}</span><span>${escapeHtml(name)}</span></label>`;
  });
  const descriptions = chatStrategies.map(({ id, name, description }) =>
    `<div><dt>${escapeHtml(id)} · ${escapeHtml(name)}</dt><dd>${escapeHtml(description)}</dd></div>`);
  return `<legend>回答版本</legend><div class="strategy-options">${choices.join("")}</div>
    <div class="strategy-foot"><span id="strategy-count" aria-live="polite"></span>
    <details class="strategy-guide"><summary>查看各档策略说明</summary><dl>${descriptions.join("")}</dl></details></div>`;
}
function restoreStrategies() {
  let ids = ["L0", "L2"];
  try {
    const saved = JSON.parse(localStorage.getItem("topic01-strategies:" + signedUser.username));
    if (Array.isArray(saved) && saved.some((id) => chatStrategies.some((s) => s.id === id))) ids = saved;
  } catch {}
  return chatStrategies.filter((strategy) => ids.includes(strategy.id)).map((strategy) => strategy.id);
}
function responseCards(answers) {
  const cards = answers.map((answer) => {
    const strategy = chatStrategies.find((item) => item.id === answer.strategy);
    const label = strategy?.name || "策略回答";
    return `<article class="version-card"><header><strong><span class="strategy-code">${escapeHtml(answer.strategy)}</span>
      ${escapeHtml(label)}</strong><span class="version-engine">${escapeHtml(answer.engine || "")}</span></header>
      <div class="version-text">${escapeHtml(answer.content)}</div></article>`;
  });
  return `<section class="version-group" aria-label="同一问题的策略回答">${cards.join("")}</section>`;
}
function conversationHTML() {
  const blocks = [];
  let index = 0;
  while (index < conversation.length) {
    const row = conversation[index++];
    if (row.role !== "assistant" || !row.group_id || !row.strategy) {
      blocks.push(messageHTML(row));
      continue;
    }
    const answers = [row];
    while (index < conversation.length && conversation[index].role === "assistant" &&
           conversation[index].group_id === row.group_id) answers.push(conversation[index++]);
    blocks.push(responseCards(answers));
  }
  return blocks.join("");
}
function messageHTML(m) {
  const own = m.role === "user";
  return `<article class="chat-row ${own ? "own" : ""}"><div class="avatar">${icon(own ? "user" : "vault")}</div><div class="msg-block"><div class="msg-meta"><b>${own ? "我" : "守密助手"}</b>${!own && m.engine ? `<span>${escapeHtml(m.engine)}</span>` : ""}${m.created_at ? `<time datetime="${escapeHtml(m.created_at)}">${escapeHtml(stamp(m.created_at))}</time>` : ""}</div><div class="bubble">${escapeHtml(m.content)}</div></div></article>`;
}
function drawConversation() {
  const body = document.querySelector("#chat-body");
  const clear = document.querySelector("#clear-messages");
  clear.disabled = !conversation.length || chatPending;
  if (!conversation.length && !chatPending) {
    body.innerHTML = `<div class="welcome"><div class="welcome-content"><h2>今天想聊些什么？</h2><p>我是守密助手。你可以从计算机基础或账号安全开始。</p></div><div class="welcome-seal" aria-hidden="true"><canvas data-vault></canvas></div></div><span class="starters-label">试着问助手</span><div class="starters">${suggestions.map(([ico, msg]) => `<button type="button" class="starter" data-prompt="${escapeHtml(msg)}">${icon(ico)}<span>${escapeHtml(msg)}</span></button>`).join("")}</div>`;
    attachArt();
    body.querySelectorAll("[data-prompt]").forEach(
      (b) =>
        (b.onclick = () => {
          const box = document.querySelector("#message");
          box.value = b.dataset.prompt;
          box.dispatchEvent(new Event("input"));
          box.focus();
        }),
    );
  } else {
    const pending = chatPending
      ? `<div class="version-pending" role="status">正在处理所选版本 · ${selectedStrategies.map(escapeHtml).join("、")}…</div>` : "";
    body.innerHTML = `<div id="chat-list" class="chat-list" role="log" aria-label="对话记录">${conversationHTML()}${pending}</div>`;
    const list = document.querySelector("#chat-list");
    // Start at the newest answer's heading even when a comparison is taller than the viewport.
    const last = list.lastElementChild;
    if (last) list.scrollTop = last.getBoundingClientRect().top - list.getBoundingClientRect().top;
  }
}
async function renderChat() {
  const page = shell("chat", "我的对话");
  page.innerHTML =
    head(
      "CONVERSATION",
      "我的对话",
      "选择一档单独提问，或勾选多档查看同一问题的不同回答。",
      `<button class="button" id="clear-messages" disabled>${icon("wipe")}清空对话</button>`,
    ) +
    `<section class="surface chat-surface"><div class="strategy-toolbar"><fieldset id="strategy-picker" class="strategy-picker" disabled><legend>回答版本</legend></fieldset></div>
    <div class="chat-body" id="chat-body"><div class="empty" role="status">正在读取会话…</div></div><div class="compose-shell"><p id="chat-error" class="feedback" role="alert"></p>
    <form id="compose" class="compose"><label for="message" class="sr-only">输入问题</label><textarea id="message" name="message" rows="2" maxlength="2000" placeholder="输入你想问的问题…" disabled></textarea><button id="send-message" class="button primary" disabled type="submit">${icon("send")}发送</button></form>
    <div class="compose-foot"><span>Enter 发送 · Shift + Enter 换行</span><span id="count" class="mono">0 / 2000</span></div></div></section>`;
  const box = document.querySelector("#message"),
    form = document.querySelector("#compose"),
    picker = document.querySelector("#strategy-picker"),
    send = document.querySelector("#send-message"),
    error = document.querySelector("#chat-error");
  function sync() {
    document.querySelector("#count").textContent = `${box.value.length} / 2000`;
    picker.disabled = box.disabled || chatPending;
    send.disabled = box.disabled || chatPending || !box.value.trim() || !selectedStrategies.length;
    const count = document.querySelector("#strategy-count");
    if (count) count.textContent = selectedStrategies.length
      ? `已选 ${selectedStrategies.length} 档 · ${selectedStrategies.length > 1 ? "同题对照" : "单档回答"}`
      : "请至少选择一个版本";
  }
  picker.addEventListener("change", () => {
    selectedStrategies = Array.from(picker.querySelectorAll("input:checked"), (input) => input.value);
    try {
      localStorage.setItem("topic01-strategies:" + signedUser.username, JSON.stringify(selectedStrategies));
    } catch {}
    sync();
  });
  box.addEventListener("input", sync);
  box.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!send.disabled) form.requestSubmit();
    }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const message = box.value.trim();
    if (chatPending || !message || !selectedStrategies.length) return;
    chatPending = true;
    box.value = "";
    box.disabled = true;
    sync();
    error.textContent = "";
    drawConversation();
    try {
      const result = await api("/api/chat", "POST", { message, strategies: selectedStrategies });
      if (typeof result.user_content === "string" && Array.isArray(result.answers)) {
        conversation.push(
          { role: "user", content: result.user_content, created_at: result.created_at, group_id: result.group_id },
          ...result.answers.map((answer) => ({
            role: "assistant",
            group_id: result.group_id,
            strategy: answer.strategy,
            content: answer.reply,
            created_at: result.created_at,
            engine: answer.engine,
          })),
        );
      } else {
        conversation = (await api("/api/messages")).messages;
      }
    } catch (err) {
      box.value = message;
      error.textContent = err.message;
      try {
        conversation = (await api("/api/messages")).messages;
      } catch {}
    } finally {
      chatPending = false;
      box.disabled = false;
      sync();
      drawConversation();
      box.focus();
    }
  };
  document.querySelector("#clear-messages").onclick = async (e) => {
    const button = e.currentTarget;
    if (
      !(await showDialog(
        "清空本账号的对话？",
        "<p>清空后无法恢复，你可以随时开始新对话。</p>",
        "清空对话",
      ))
    )
      return;
    box.disabled = true;
    button.disabled = true;
    sync();
    try {
      await api("/api/messages", "DELETE");
      conversation = [];
      drawConversation();
      error.textContent = "";
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
    } finally {
      box.disabled = false;
      sync();
      box.focus();
    }
  };
  try {
    const [history, catalog] = await Promise.all([api("/api/messages"), api("/api/strategies")]);
    conversation = history.messages;
    chatStrategies = catalog.strategies;
    selectedStrategies = restoreStrategies();
    picker.innerHTML = strategyPickerHTML();
    drawConversation();
    box.disabled = false;
    sync();
  } catch (err) {
    const body = document.querySelector("#chat-body");
    body.innerHTML = retryHtml(err);
    body.querySelector("[data-retry]").onclick = renderChat;
  }
}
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
function routeAdmin() {
  if (location.hash === "#logs") renderLogs();
  else renderOverview();
}
async function start() {
  if (!root) return;
  const page = location.pathname.replace(/\/$/, "") || "/";
  if (page === "/" || page === "/index.html" || page === "/login" || page === "/admin/login") {
    renderEntry(page === "/admin/login");
    return;
  }
  if (!["/admin", "/app"].includes(page)) return;
  try {
    signedUser = (await api("/api/me")).user;
    if (!signedUser) {
      location.replace(page === "/admin" ? "/admin/login" : "/login");
      return;
    }
    if (isAdmin() && page !== "/admin") {
      location.replace("/admin");
      return;
    }
    if (!isAdmin() && page !== "/app") {
      location.replace("/app");
      return;
    }
    if (isAdmin()) {
      addEventListener("hashchange", routeAdmin);
      routeAdmin();
    } else renderChat();
  } catch (err) {
    root.innerHTML = retryHtml(err);
    root.querySelector("[data-retry]").onclick = start;
  }
}
start();
