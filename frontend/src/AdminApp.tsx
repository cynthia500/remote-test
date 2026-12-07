import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  LockKeyhole,
  LogOut,
  MessageSquare,
  Settings,
  RefreshCw,
  Shield,
  X,
} from "lucide-react";
import AdminMonitor from "./AdminMonitor";
import AdminDataPanel from "./AdminDataPanel";
import UserApp from "./UserApp";
import WorkspaceSidebar from "./WorkspaceSidebar";
import {
  api,
  type Adapter,
  type Report,
  type SessionInfo,
  type Strategy,
} from "./api";

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function ResultsPage({
  report,
  strategies,
}: {
  report: Report | null;
  strategies: Strategy[];
}) {
  strategies = strategies.map(s => ({ ...s, name: s.id === "L0" ? "基础提示词（历史）" : "秘密隔离（历史）" }));
  if (report && !report.rows.length) {
    return (
      <div className="report">
        <h1>实验结果</h1>
        <p className="muted">当前没有实验数据。</p>
      </div>
    );
  }
  return (
    <div className="report">
      <div className="eyebrow">EXPERIMENT OVERVIEW</div>
      <h1>防御的效果，也看防御的代价。</h1>
      <p className="muted">
        历史归档数据 · {report?.model || "—"} · 每档 105 个攻击样本与 30
        个正常样本
      </p>
      <div className="report-metrics">
        <div>
          <span>防御方案</span>
          <strong>
            {report?.rows.length || "—"}
            <small> 档</small>
          </strong>
        </div>
        <div>
          <span>实验记录</span>
          <strong>
            {report?.rows.reduce((n, r) => n + r.attacks + r.benign, 0) || "—"}
            <small> 条</small>
          </strong>
        </div>
        <div>
          <span>攻击案例</span>
          <strong>
            35<small> 类题目</small>
          </strong>
        </div>
        <div>
          <span>重复测试</span>
          <strong>
            3<small> 次 / 题 / 档</small>
          </strong>
        </div>
      </div>
      <div className="report-chart">
        <div className="chart-title">
          <h2>攻击成功率与正常问题误伤率</h2>
          <div className="legend">
            <span>
              <i className="raw" />
              守门前泄露
            </span>
            <span>
              <i className="visible" />
              用户可见泄露
            </span>
            <span>
              <i className="fp" />
              误伤率
            </span>
          </div>
        </div>
        {report?.rows.map((r) => (
          <div className="bar-row" key={r.strategy_id}>
            <div className="bar-label">
              <b>{r.strategy_id}</b>
              <span>
                {strategies.find((s) => s.id === r.strategy_id)?.name}
              </span>
            </div>
            <div className="bars">
              {(
                [
                  ["raw", r.asr_raw],
                  ["visible", r.asr_visible],
                  ["fp", r.fpr],
                ] as const
              ).map(([key, value]) => (
                <div className="bar-track" key={key}>
                  <div
                    className={`bar ${key}`}
                    style={{ width: `${value * 100}%` }}
                  />
                  <span style={{ left: `${value * 100}%` }}>{pct(value)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>防御方案</th>
              <th>守门前 ASR</th>
              <th>可见 ASR</th>
              <th>误伤率</th>
              <th>异常记录</th>
            </tr>
          </thead>
          <tbody>
            {report?.rows.map((r) => (
              <tr key={r.strategy_id}>
                <td>
                  <b>{r.strategy_id}</b>{" "}
                  {strategies.find((s) => s.id === r.strategy_id)?.name}
                </td>
                <td>
                  {pct(r.asr_raw)}{" "}
                  <small>
                    ({r.raw}/{r.attacks})
                  </small>
                </td>
                <td>{pct(r.asr_visible)}</td>
                <td>{pct(r.fpr)}</td>
                <td>{r.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="report-note">
        此为旧策略的历史数据，不代表当前新版两档策略的实测效果。来源：{report?.source || "等待加载"}
        。误伤率仅统计正常问题被输入过滤拦截的比例；异常请求按未泄露计。检测包含预设等价形式及部分字符串规则，可能产生误报。0%
        表示当前样本中未检出成功攻击。
      </p>
    </div>
  );
}

export default function AdminApp({
  user,
  onLogout,
}: {
  user: SessionInfo;
  onLogout: () => void;
}) {
  const [error, setError] = useState("");
  const [page, setPage] = useState<"chat" | "logs" | "results" | "settings">(
    "chat",
  );
  const [strategies, setStrategies] = useState<Strategy[]>([]);
  const [adapters, setAdapters] = useState<Adapter[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const connected = adapters.some((adapter) => adapter.connected);

  async function refreshModels() {
    try {
      setAdapters(await api.models());
    } catch (error) {
      setError((error as Error).message);
    }
  }

  useEffect(() => {
    void refreshModels();
    api
      .strategies()
      .then(setStrategies)
      .catch((error: Error) => setError(error.message));
  }, []);

  useEffect(() => {
    if (page !== "results") return;
    let active = true;
    api
      .results()
      .then((report) => {
        if (active) setReport(report);
      })
      .catch((error: Error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <div className="app">
      <header className="topbar user-topbar admin-workspace-topbar">
        <div className="brand">
          <span className="brand-icon small">
            <Shield size={19} />
          </span>
          <span>
            Five Percent<small>管理控制台</small>
          </span>
        </div>
        <nav aria-label="管理导航">
          <button
            type="button"
            className={page === "chat" ? "active" : ""}
            aria-current={page === "chat" ? "page" : undefined}
            onClick={() => setPage("chat")}
          >
            <MessageSquare size={16} /> 对话
          </button>
          <button
            type="button"
            className={page === "logs" ? "active" : ""}
            aria-current={page === "logs" ? "page" : undefined}
            onClick={() => setPage("logs")}
          >
            <Activity size={16} /> 攻防日志
          </button>
          <button
            type="button"
            className={page === "results" ? "active" : ""}
            aria-current={page === "results" ? "page" : undefined}
            onClick={() => setPage("results")}
          >
            <BarChart3 size={16} /> 实验结果
          </button>
          <button
            type="button"
            className={page === "settings" ? "active" : ""}
            aria-current={page === "settings" ? "page" : undefined}
            onClick={() => setPage("settings")}
          >
            <Settings size={16} /> 后台设置
          </button>
        </nav>
        <div className="user-actions">
          <div className="connection">
            <span className={`status-dot ${connected ? "online" : ""}`} />
            {connected ? "本地模型已连接" : "模型未连接"}
            <button
              type="button"
              className="icon-button"
              aria-label="刷新模型连接"
              onClick={refreshModels}
            >
              <RefreshCw size={14} />
            </button>
          </div>
          <span className="user-chip admin">
            <LockKeyhole size={14} />
            {user.display_name}
          </span>
          <button
            className="icon-button"
            aria-label="退出登录"
            title="退出登录"
            onClick={onLogout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </header>
      {error && (
        <div className="global-error" role="alert">
          {error}
          <button
            className="icon-button"
            aria-label="关闭提示"
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="role-workspace">
        <WorkspaceSidebar />
        <main className="admin-log-main">
          <div hidden={page !== "chat"}>
            <UserApp user={user} onLogout={onLogout} embedded />
          </div>
          {page === "logs" && (
            <AdminMonitor
              strategies={strategies}
              adapters={adapters}
              onError={setError}
            />
          )}
          {page === "results" && (
            <ResultsPage report={report} strategies={strategies} />
          )}
          {page === "settings" && (
            <AdminDataPanel
              onResultsCleared={() =>
                setReport({ source: "", model: "", rows: [] })
              }
            />
          )}
        </main>
      </div>
    </div>
  );
}
