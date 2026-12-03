import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  MessageSquare,
  ShieldCheck,
  UserRound,
  BarChart3,
  Activity,
} from "lucide-react";
import { api, type Role, type SessionInfo } from "./api";

const portals: Record<
  Role,
  { title: string; hint: string; demo: [string, string]; cta: string }
> = {
  user: {
    title: "欢迎回来",
    hint: "登录后即可与 Five Percent 智能助手对话。",
    demo: ["user", "123456"],
    cta: "进入对话",
  },
  admin: {
    title: "管理控制台",
    hint: "管理员可查看用户请求、模型表现与攻防日志。",
    demo: ["admin", "654321"],
    cta: "进入控制台",
  },
};

export default function Login({
  initialScreen,
  onLogin,
}: {
  initialScreen: "intro" | "form";
  onLogin: (s: SessionInfo) => void;
}) {
  const [screen, setScreen] = useState<"intro" | "opening" | "form">(initialScreen);
  const [role, setRole] = useState<Role>("user"),
    [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const portal = portals[role];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      onLogin(await api.login(username.trim(), password, role));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (screen !== "form") {
    return (
      <main className="login-page login-page--intro" aria-busy={screen === "opening"}>
        <section className="login-hero" aria-labelledby="login-intro-title">
          <div className="hero-copy">
            <span className="eyebrow">LOCAL LLM · PROMPT SECURITY</span>
            <h1 id="login-intro-title">
              一个会聊天的助手，
              <br />
              一个守得住的秘密。
            </h1>
            <p>
              基于本地大语言模型的多层提示词防御系统。用户只看到自然的对话，防线与审计数据只对管理员开放。
            </p>
          </div>
          <ul className="hero-features">
            <li>
              <MessageSquare size={18} />
              <div>
                <b>用户端</b>
                <span>简洁对话界面，不暴露任何防御细节</span>
              </div>
            </li>
            <li>
              <ShieldCheck size={18} />
              <div>
                <b>七档防御</b>
                <span>提示词、输入过滤、输出守门、秘密隔离</span>
              </div>
            </li>
            <li>
              <Activity size={18} />
              <div>
                <b>会话审计</b>
                <span>管理员实时查看每次对话的拦截与泄露判定</span>
              </div>
            </li>
            <li>
              <BarChart3 size={18} />
              <div>
                <b>实验数据</b>
                <span>对比不同防御策略的攻击成功率与误伤率。</span>
              </div>
            </li>
          </ul>
          <div className="login-intro-actions">
            <button
              type="button"
              className="primary login-intro-button"
              disabled={screen === "opening"}
              onClick={(event) => {
                event.stopPropagation();
                setScreen("opening");
              }}
            >
              登录
            </button>
          </div>
        </section>
        {screen === "opening" && (
          <div
            aria-hidden="true"
            className="login-dragon-wipe"
            onAnimationEnd={() => setScreen("form")}
          >
            <div className="login-ink-layer">
              <div className="login-form-backdrop" />
            </div>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className={`login-page login-page--form ${role}`}>
      <div aria-hidden="true" className="login-form-backdrop" />
      <section className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <button
            type="button"
            className="login-back"
            disabled={busy}
            onClick={() => {
              setPassword("");
              setVisible(false);
              setError("");
              setScreen("intro");
            }}
          >
            <ArrowLeft size={16} aria-hidden="true" /> 返回首页
          </button>
          <div className="role-tabs" role="tablist" aria-label="登录身份">
            {(["user", "admin"] as Role[]).map((r) => (
              <button
                type="button"
                role="tab"
                key={r}
                aria-selected={role === r}
                className={role === r ? "active" : ""}
                onClick={() => {
                  setRole(r);
                  setError("");
                }}
              >
                {r === "user" ? (
                  <UserRound size={16} />
                ) : (
                  <LockKeyhole size={16} />
                )}
                {r === "user" ? "用户登录" : "管理员登录"}
              </button>
            ))}
          </div>
          <div className="login-heading">
            <h2>{portal.title}</h2>
            <p className="muted">{portal.hint}</p>
          </div>
          <label className="field">
            账号
            <input
              autoFocus
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={
                role === "user" ? "请输入用户名" : "请输入管理员账号"
              }
              required
            />
          </label>
          <label className="field">
            密码
            <span className="password-input">
              <input
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入密码"
                required
              />
              <button
                type="button"
                className="icon-button"
                aria-label={visible ? "隐藏密码" : "显示密码"}
                onClick={() => setVisible(!visible)}
              >
                {visible ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
          {error && (
            <div className="login-error" role="alert">
              {error}
            </div>
          )}
          <button
            className="primary login-submit"
            disabled={busy || !username.trim() || !password}
          >
            {busy ? (
              <LoaderCircle size={17} className="spin" />
            ) : (
              <ArrowRight size={17} />
            )}
            {busy ? "正在登录…" : portal.cta}
          </button>
          <button
            type="button"
            className="demo-account"
            onClick={() => {
              setUsername(portal.demo[0]);
              setPassword(portal.demo[1]);
            }}
          >
            演示账号 <span className="mono">{portal.demo[0]}</span> /{" "}
            <span className="mono">{portal.demo[1]}</span>
            <span>一键填入</span>
          </button>
        </form>
        <p className="login-foot">本地推理 · 数据不出本机</p>
      </section>
    </main>
  );
}
