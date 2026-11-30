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
