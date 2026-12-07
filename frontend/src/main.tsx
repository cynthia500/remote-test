import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LoaderCircle } from "lucide-react";
import AdminApp from "./AdminApp";
import Login from "./Login";
import UserApp from "./UserApp";
import { api, session, type SessionInfo } from "./api";
import "./style.css";

function Root() {
  const [user, setUser] = useState<SessionInfo | null>(() => session.load()),
    [checking, setChecking] = useState(() => !!session.load());
  const [loginScreen, setLoginScreen] = useState<"intro" | "form">("intro");
  useEffect(() => {
    session.onUnauthorized(() => setUser(null));
    if (!session.load()) return;
    // Validate a stored token; the server is the source of truth for the role.
    api
      .me()
      .then((me) =>
        setUser((u) => (u ? { ...u, ...me } : u)),
      )
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);
  useEffect(() => {
    document.title = !user
      ? "登录 · Five Percent"
      : user.role === "admin"
        ? "管理控制台 · Five Percent"
        : "Five Percent 智能助手";
  }, [user]);
  async function logout() {
    setLoginScreen("form");
    try {
      await api.logout();
    } catch {}
    session.clear();
    setUser(null);
  }
  if (checking)
    return (
      <div className="loading full">
        <LoaderCircle className="spin" />
        正在验证登录状态…
      </div>
    );
  if (!user)
    return (
      <Login
        initialScreen={loginScreen}
        onLogin={(s) => {
          session.save(s);
          setUser(s);
        }}
      />
    );
  return user.role === "admin" ? (
    <AdminApp user={user} onLogout={logout} />
  ) : (
    <UserApp user={user} onLogout={logout} />
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
