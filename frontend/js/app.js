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
