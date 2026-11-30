// Keep a previously opened private page aligned with the current browser login.
(() => {
  const requiredRole = { "/admin": "admin", "/admin/experiment": "admin", "/app": "user" }[location.pathname];
  if (!requiredRole) return;
  const entry = requiredRole === "admin" ? "/admin/login" : "/login";

  function leave() {
    document.documentElement.style.visibility = "hidden";
    location.replace(entry);
  }
  window.addEventListener("storage", (event) => {
    if (event.key === "topic01_auth_change") leave();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) return;
    try {
      const response = await fetch("/api/me", { cache: "no-store" });
      const { user } = await response.json();
      if (user?.role !== requiredRole) leave();
    } catch {
      // If the local service stops, protect an inactive tab on its next visit.
      leave();
    }
  });
})();
