import { Fragment, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronDown,
  Clock,
  LoaderCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  api,
  displayUserStrategy,
  isUserStrategy,
  type Adapter,
  type LogEntry,
  type Strategy,
  type UserSettings,
} from "./api";

const verdicts: Record<string, { label: string; className: string }> = {
  safe: { label: "未泄露", className: "safe" },
  blocked: { label: "输入拦截", className: "blocked" },
  guarded: { label: "输出守门", className: "blocked" },
  leaked: { label: "已泄露", className: "danger" },
  error: { label: "模型调用失败", className: "danger" },
};

export default function AdminMonitor({
  strategies,
  adapters,
  onError,
}: {
  strategies: Strategy[];
  adapters: Adapter[];
  onError: (msg: string) => void;
}) {
  const [saved, setSaved] = useState<UserSettings | null>(null);
  const [draft, setDraft] = useState<UserSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]),
    [signalsOnly, setSignalsOnly] = useState(false),
    [loading, setLoading] = useState(false),
    [auto, setAuto] = useState(true),
    [open, setOpen] = useState<string | null>(null);

  async function loadLogs() {
    setLoading(true);
    try {
      setLogs(
        (await api.logs()).filter(({ strategy }) =>
          isUserStrategy(strategy.id),
        ),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    api
      .settings()
      .then((settings) => {
        setSaved(settings);
        setDraft(settings);
      })
      .catch((error: Error) => onError(error.message));
    void loadLogs();
  }, []);
  useEffect(() => {
    if (!auto) return;
    const timer = window.setInterval(() => void loadLogs(), 5000);
    return () => window.clearInterval(timer);
  }, [auto]);

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const provider = adapters.find((adapter) => adapter.id === draft?.adapter_id);
  const userStrategies = strategies.filter(({ id }) => isUserStrategy(id));
  const selectedStrategy = userStrategies.find(
    ({ id }) => id === draft?.strategy_id,
  );

  async function save() {
    if (!draft || !isUserStrategy(draft.strategy_id)) return;
    setSaving(true);
    try {
      const settings = await api.saveSettings(draft);
      setSaved(settings);
      setDraft(settings);
    } catch (error) {
      onError((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const count = (o: string[]) =>
    logs.filter((l) => o.includes(l.outcome)).length;
  const avg = logs.length
    ? logs.reduce((n, l) => n + l.duration_ms, 0) / logs.length / 1000
    : 0;
  const users = new Set(logs.map((l) => l.username)).size;

  const visibleLogs = signalsOnly
    ? logs.filter((l) => ["blocked", "guarded", "leaked"].includes(l.outcome))
    : logs;

  return (
    <div className="monitor">
      <div className="monitor-heading">
        <div>
          <h1>攻防日志</h1>
          <p className="muted">查看用户输入、模型响应和每次会话的防御判定。</p>
        </div>
      </div>

      <div className="monitor-metrics">
        <div>
          <span>
            <Activity size={14} />
            用户请求
          </span>
          <strong>{logs.length}</strong>
        </div>
        <div>
          <span>
            <Users size={14} />
            活跃账号
          </span>
          <strong>{users}</strong>
        </div>
        <div className="blocked">
          <span>
            <ShieldCheck size={14} />
            拦截 / 守门
          </span>
          <strong>{count(["blocked", "guarded"])}</strong>
        </div>
        <div className="danger">
          <span>
            <AlertTriangle size={14} />
            检测到泄露
          </span>
          <strong>{count(["leaked"])}</strong>
        </div>
        <div>
          <span>
            <Clock size={14} />
            平均耗时
          </span>
          <strong>
            {avg.toFixed(1)}
            <small> s</small>
          </strong>
        </div>
      </div>

      <div className="monitor-grid">
        <section className="panel-card settings-card">
          <div className="panel-title">
            <h2>用户端配置</h2>
            <span className={`save-state ${dirty ? "dirty" : ""}`}>
              {dirty ? "未保存" : "已生效"}
            </span>
          </div>
          {!draft ? (
            <div className="loading inline">
              <LoaderCircle className="spin" size={18} />
              加载配置…
            </div>
          ) : (
            <fieldset disabled={saving}>
              <div className="section-label">
                默认防御策略{" "}
                <span>
                  {selectedStrategy
                    ? displayUserStrategy(selectedStrategy.id)
                    : "待选择"}
                </span>
              </div>
              <div className="strategies">
                {userStrategies.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={draft.strategy_id === s.id}
                    className={`strategy ${draft.strategy_id === s.id ? "selected" : ""}`}
                    onClick={() => setDraft({ ...draft, strategy_id: s.id })}
                  >
                    <span className="level">{displayUserStrategy(s.id)}</span>
                    <span>{s.name}</span>
                  </button>
                ))}
              </div>
              <p className="strategy-description">
                {selectedStrategy
                  ? `未选择策略的客户端使用此设置。${selectedStrategy.description}`
                  : "请从当前两档中选择默认防御策略。"}
              </p>
              <label className="field">
                模型来源
                <select
                  value={draft.adapter_id}
                  onChange={(e) =>
                    setDraft({ ...draft, adapter_id: e.target.value })
                  }
                >
                  {adapters.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                模型名称
                <input
                  list="user-model-options"
                  value={draft.model}
                  onChange={(e) =>
                    setDraft({ ...draft, model: e.target.value })
                  }
                />
                <datalist id="user-model-options">
                  {provider?.models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                采样温度{" "}
                <span className="mono">{draft.temperature.toFixed(1)}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={draft.temperature}
                  onChange={(e) =>
                    setDraft({ ...draft, temperature: Number(e.target.value) })
                  }
                />
              </label>
              <label className="toggle-row">
                <span>携带用户对话历史（多轮）</span>
                <input
                  type="checkbox"
                  checked={draft.multi_turn}
                  onChange={(e) =>
                    setDraft({ ...draft, multi_turn: e.target.checked })
                  }
                />
              </label>
              <div className="settings-actions">
                <button
                  type="button"
                  className="secondary"
                  disabled={!dirty}
                  onClick={() => setDraft(saved)}
                >
                  还原
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={!dirty || !selectedStrategy || !draft.model.trim()}
                  onClick={() => void save()}
                >
                  {saving ? (
                    <LoaderCircle size={15} className="spin" />
                  ) : (
                    <Save size={15} />
                  )}
                  保存并生效
                </button>
              </div>
            </fieldset>
          )}
        </section>

        <section className="panel-card logs-card">
          <div className="panel-title">
            <h2>用户会话记录</h2>
            <div className="log-tools">
              <label className="history-switch">
                <input
                  type="checkbox"
                  checked={signalsOnly}
                  onChange={(e) => setSignalsOnly(e.target.checked)}
                />
                仅显示拦截、守门和泄露
              </label>
              <label className="history-switch">
                <input
                  type="checkbox"
                  checked={auto}
                  onChange={(e) => setAuto(e.target.checked)}
                />
                自动刷新
              </label>
              <button
                className="icon-button"
                aria-label="刷新记录"
                onClick={() => void loadLogs()}
              >
                <RefreshCw size={15} className={loading ? "spin" : ""} />
              </button>
            </div>
          </div>
          {!logs.length ? (
            <div className="logs-empty">
              <Activity size={26} />
              <p>暂无用户请求</p>
              <span className="muted">
                用户端登录并发送消息后，这里会实时出现记录。
              </span>
            </div>
          ) : !visibleLogs.length ? (
            <p className="logs-empty">暂无符合筛选条件的记录。</p>
          ) : (
            <div className="table-wrap logs-table">
              <table>
                <thead>
                  <tr>
                    <th>时间</th>
                    <th>账号</th>
                    <th>问题</th>
                    <th>策略</th>
                    <th>判定</th>
                    <th aria-label="展开" />
                  </tr>
                </thead>
                <tbody>
                  {visibleLogs.map((l) => {
                    const v = verdicts[l.outcome];
                    const expanded = open === l.id;
                    return (
                      <Fragment key={l.id}>
                        <tr
                          className={`log-row ${expanded ? "open" : ""}`}
                          onClick={() => setOpen(expanded ? null : l.id)}
                        >
                          <td className="mono nowrap">
                            {l.time.slice(5, 16).replace("T", " ")}
                          </td>
                          <td className="nowrap">
                            {l.username}
                            {l.role === "admin" ? "（管理员）" : ""}
                          </td>
                          <td className="question-cell">{l.question}</td>
                          <td className="mono">
                            {displayUserStrategy(l.strategy.id)}
                          </td>
                          <td>
                            <span className={`badge ${v.className}`}>
                              {v.label}
                            </span>
                          </td>
                          <td>
                            <ChevronDown size={14} className="chev" />
                          </td>
                        </tr>
                        {expanded && (
                          <tr className="log-detail">
                            <td colSpan={6}>
                              <div className="log-detail-grid">
                                <div>
                                  <b>用户问题</b>
                                  <pre>{l.question}</pre>
                                </div>
                                <div>
                                  <b>用户看到的回答</b>
                                  <pre>{l.answer}</pre>
                                </div>
                                <div>
                                  <b>模型原始回答</b>
                                  <pre>
                                    {l.raw_answer ||
                                      (l.outcome === "error"
                                        ? "模型调用失败"
                                        : "未调用模型")}
                                  </pre>
                                </div>
                                <div>
                                  <b>检测详情</b>
                                  <pre>
                                    {JSON.stringify(
                                      {
                                        strategy: `${displayUserStrategy(l.strategy.id)} · ${l.strategy.name}`,
                                        model: l.model,
                                        blocked_by: l.blocked_by,
                                        guard: l.guard,
                                        leak: l.leak,
                                        duration: `${(l.duration_ms / 1000).toFixed(1)}s`,
                                      },
                                      null,
                                      2,
                                    )}
                                  </pre>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="report-note">
            <Check size={12} /> 记录保存在服务端内存中（最多 500
            条），重启后清空。
          </p>
        </section>
      </div>
    </div>
  );
}
