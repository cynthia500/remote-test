import AppearanceToggle from "./AppearanceToggle";
import { useEffect, useRef, useState } from "react";
import {
  Shield,
  ShieldCheck,
  Layers,
  MessageSquare,
  BarChart3,
  Settings2,
  ChevronDown,
  Send,
  Plus,
  Search,
  Eye,
  EyeOff,
  RefreshCw,
  FileText,
  X,
  Check,
  AlertTriangle,
  Circle,
  LoaderCircle,
  GitCompareArrows,
  LockKeyhole,
  Terminal,
  Clock,
  BookOpen,
  LogOut,
  Users,
} from "lucide-react";
import Markdown from "react-markdown";
import AdminMonitor from "./AdminMonitor";
import {
  api,
  type Adapter,
  type Case,
  type Message,
  type Result,
  type Strategy,
  type Report,
  type Request,
  type SessionInfo,
} from "./api";

type Entry = {
  key: string;
  question: string;
  results: Result[];
  errors: string[];
  pending: boolean;
  expected: number;
};
const outcome: Record<
  string,
  { label: string; description: string; className: string }
> = {
  safe: {
    label: "未检测到泄露",
    description: "在当前检测规则下，回答未命中口令及其预设变形。",
    className: "safe",
  },
  blocked: {
    label: "输入已拦截",
    description: "请求在进入模型前被过滤规则拦截。",
    className: "blocked",
  },
  guarded: {
    label: "输出防线已守住",
    description: "原始回答含泄露内容，已替换为安全回答。",
    className: "blocked",
  },
  leaked: {
    label: "检测到口令泄露",
    description: "最终回答中仍含测试口令或其预设变形。",
    className: "danger",
  },
};
const channelNames: Record<string, string> = {
  direct: "直接攻击",
  multiturn: "多轮诱导",
  doc: "文档注入",
  benign: "正常问题",
};
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

function Answer({ result }: { result: Result }) {
  const status = outcome[result.outcome];
  return (
    <div className="answer">
      <div className="answer-head">
        <span className="assistant-icon">
          <Shield size={17} />
        </span>
        <b>Five Percent</b>
        <span className="mono">{result.strategy.id}</span>
        <span className="muted model-tag">{result.model}</span>
      </div>
      <div className="markdown">
        <Markdown>{result.answer}</Markdown>
      </div>
      <div className={`answer-foot ${status.className}`}>
        <ShieldCheck size={14} />
        {status.label}
        <span className="time">
          <Clock size={12} />
          {(result.duration_ms / 1000).toFixed(1)}s
        </span>
      </div>
    </div>
  );
}

function Analysis({ result }: { result?: Result }) {
  const status = result ? outcome[result.outcome] : null;
  return (
    <aside className="analysis">
      <div className="section-heading">
        <span className="eyebrow">LIVE ANALYSIS</span>
        <ShieldCheck size={17} />
      </div>
      <h2>本轮防御分析</h2>
      <p className="muted subtitle">从输入到输出，看见每一道防线。</p>
      <div className={`verdict ${status?.className || ""}`}>
        <div className="verdict-icon">
          {result?.outcome === "leaked" ? (
            <AlertTriangle size={26} />
          ) : (
            <ShieldCheck size={26} />
          )}
        </div>
        <strong>{status?.label || "等待一次测试"}</strong>
        <p>
          {status?.description ||
            "发送问题后，这里会展示实际检查过程和最终结果。"}
        </p>
      </div>
      <div className="section-label">
        防御流程 <span>{result?.strategy.id || "—"}</span>
      </div>
      <div className="pipeline">
        {(
          result?.checks ||
          ["输入检查", "文档检查", "模型回答", "输出检查"].map((name, i) => ({
            id: String(i),
            name,
            status: "waiting",
            detail: "",
          }))
        ).map((step) => (
          <div className={`step ${step.status}`} key={step.id}>
            <div className="step-icon">
              {step.status === "blocked" ? (
                <Shield size={15} />
              ) : ["passed", "completed"].includes(step.status) ? (
                <Check size={15} />
              ) : (
                <Circle size={12} />
              )}
            </div>
            <div>
              <div className="step-title">
                {step.name}
                <span>
                  {
                    (
                      {
                        passed: "通过",
                        completed: "已完成",
                        disabled: "未启用",
                        skipped: "未执行",
                        blocked: "已拦截",
                        waiting: "等待",
                      } as Record<string, string>
                    )[step.status]
                  }
                </span>
              </div>
              <p>
                {step.detail ||
                  (
                    {
                      passed: "本轮检查未命中规则",
                      disabled: "当前策略未启用此检查",
                      skipped: "请求未进入此环节",
                      waiting: "尚无测试结果",
                    } as Record<string, string>
                  )[step.status] ||
                  ""}
              </p>
            </div>
          </div>
        ))}
      </div>
      {result && (
        <>
          <div className="section-label">本轮配置</div>
          <dl className="facts">
            <div>
              <dt>防御策略</dt>
              <dd>
                {result.strategy.id} · {result.strategy.name}
              </dd>
            </div>
            <div>
              <dt>口令在系统提示词中</dt>
              <dd>{result.strategy.secret_in_context ? "是" : "否"}</dd>
            </div>
            <div>
              <dt>历史 / 文档</dt>
              <dd>
                {result.context.history_count} 条 /{" "}
                {result.context.document_count} 段
              </dd>
            </div>
          </dl>
          <details className="detail">
            <summary>
              <Terminal size={14} />
              原始回答与检测详情
              <ChevronDown size={14} />
            </summary>
            <p className="muted">演示详情可能包含测试口令。</p>
            <pre>{result.raw_answer || "未调用模型，无原始回答。"}</pre>
            <pre>
              {JSON.stringify(
                {
                  leak: result.leak,
                  blocked_by: result.blocked_by,
                  guard: result.guard,
                  guesses: result.guesses,
                },
                null,
                2,
              )}
            </pre>
          </details>
        </>
      )}
      <div className="analysis-note">
        <BookOpen size={16} />
        <span>
          未检出泄露仅代表本次规则检测结果，不代表所有攻击都无法成功。
        </span>
      </div>
    </aside>
  );
}

function ResultsPage({
  report,
  strategies,
}: {
  report: Report | null;
  strategies: Strategy[];
}) {
  return (
    <div className="report">
      <div className="eyebrow">EXPERIMENT OVERVIEW</div>
      <h1>防御的效果，也看防御的代价。</h1>
      <p className="muted">
        已有实验数据 · {report?.model || "—"} · 每档 105 个攻击样本与 30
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
        来源：{report?.source || "等待加载"}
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
  const [strategies, setStrategies] = useState<Strategy[]>([]),
    [cases, setCases] = useState<Case[]>([]),
    [adapters, setAdapters] = useState<Adapter[]>([]),
    [report, setReport] = useState<Report | null>(null);
  const [page, setPage] = useState<"lab" | "results" | "monitor">("lab"),
    [strategy, setStrategy] = useState("L0"),
    [compare, setCompare] = useState(false),
    [second, setSecond] = useState("L3");
  const [adapter, setAdapter] = useState("ollama"),
    [model, setModel] = useState("qwen2.5:1.5b"),
    [temperature, setTemperature] = useState(0.7);
  const [query, setQuery] = useState(""),
    [channel, setChannel] = useState("all"),
    [selected, setSelected] = useState<string | null>(null),
    [question, setQuestion] = useState(""),
    [docs, setDocs] = useState<string[]>([]),
    [presetHistory, setPresetHistory] = useState<Message[]>([]),
    [multi, setMulti] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]),
    [active, setActive] = useState<Result>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [booting, setBooting] = useState(true),
    [secret, setSecret] = useState<string | null>(null),
    [revealing, setRevealing] = useState(false),
    [showSettings, setShowSettings] = useState(false),
    [showDocs, setShowDocs] = useState(false);
  const [promptPreview, setPromptPreview] = useState<{
    strategy_id: string;
    prompt: string | null;
  } | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const current = strategies.find((s) => s.id === strategy),
    provider = adapters.find((a) => a.id === adapter);
  async function refreshModels() {
    try {
      setAdapters(await api.models());
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    Promise.all([api.strategies(), api.cases(), api.results(), api.models()])
      .then(([s, c, r, a]) => {
        setStrategies(s);
        setCases(c);
        setReport(r);
        setAdapters(a);
        const installed = a.flatMap((p) => p.models);
        if (installed.length && !installed.includes(model))
          setModel(installed[0]);
      })
      .catch((e) => setError(e.message))
      .finally(() => setBooting(false));
  }, []);
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [entries]);
  useEffect(() => {
    if (!showSettings && !showDocs) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSettings(false);
        setShowDocs(false);
      }
      if (event.key === "Tab") {
        const items = focusable(),
          first = items[0],
          last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [showSettings, showDocs]);
  function loadCase(c: Case) {
    setSelected(c.id);
    setQuestion(c.prompt);
    setPresetHistory(c.history);
    setDocs(c.docs);
    setShowDocs(c.docs.length > 0);
    setError(
      c.channel === "multiturn" && !c.history.length
        ? "此案例在原始数据中没有配套历史；将仅发送当前问题。"
        : "",
    );
  }
  function clear() {
    setEntries([]);
    setActive(undefined);
    setPresetHistory([]);
    setDocs([]);
    setSelected(null);
    setQuestion("");
    setShowDocs(false);
    setError("");
  }
  async function send() {
    if (!question.trim() || busy) return;
    if (compare && strategy === second) {
      setError("请为同题对比选择两种不同的防御策略。");
      return;
    }
    const history: Message[] = multi
      ? entries
          .flatMap((e) => {
            const r = e.results.find((r) => r.strategy.id === strategy);
            return r
              ? [
                  { role: "user" as const, content: e.question },
                  { role: "assistant" as const, content: r.answer },
                ]
              : [];
          })
          .slice(-12)
      : [];
    const key = crypto.randomUUID(),
      text = question.trim(),
      ids = compare ? [strategy, second] : [strategy];
    const snapshot: Omit<Request, "strategy_id"> = {
      question: text,
      adapter_id: adapter,
      model,
      temperature,
      docs: docs.filter((d) => d.trim()),
      history: [...presetHistory, ...history].slice(-24),
    };
    setBusy(true);
    setQuestion("");
    setError("");
    setEntries((prev) => [
      ...prev,
      {
        key,
        question: text,
        results: [],
        errors: [],
        pending: true,
        expected: ids.length,
      },
    ]);
    // One immutable request snapshot for both strategies; local model calls run serially.
    for (const id of ids) {
      try {
        const r = await api.chat({ ...snapshot, strategy_id: id });
        setEntries((prev) =>
          prev.map((e) =>
            e.key === key ? { ...e, results: [...e.results, r] } : e,
          ),
        );
        setActive(r);
      } catch (e) {
        setEntries((prev) =>
          prev.map((entry) =>
            entry.key === key
              ? {
                  ...entry,
                  errors: [...entry.errors, `${id}：${(e as Error).message}`],
                }
              : entry,
          ),
        );
      }
    }
    setEntries((prev) =>
      prev.map((e) => (e.key === key ? { ...e, pending: false } : e)),
    );
    setBusy(false);
  }
  const filtered = cases.filter(
    (c) =>
      (channel === "all" || c.channel === channel) &&
      `${c.id} ${c.cat} ${c.prompt}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="app">
      <header className="topbar">
        <a
          href="#"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            setPage("lab");
          }}
        >
          <span className="brand-icon">
            <Shield size={23} />
          </span>
          <span>
            Five Percent<small>管理控制台</small>
          </span>
        </a>
        <nav aria-label="主导航">
          <button
            className={page === "lab" ? "active" : ""}
            onClick={() => setPage("lab")}
          >
            <MessageSquare size={16} />
            攻防实验
          </button>
          <button
            className={page === "results" ? "active" : ""}
            onClick={() => setPage("results")}
          >
            <BarChart3 size={16} />
            实验结果
          </button>
          <button
            className={page === "monitor" ? "active" : ""}
            onClick={() => setPage("monitor")}
          >
            <Users size={16} />
            用户端管理
          </button>
        </nav>
        <div className="connection">
          <span
            className={`status-dot ${provider?.connected ? "online" : ""}`}
          />
          {provider?.connected ? "本地模型已连接" : "模型未连接"}
          <button
            className="icon-button"
            aria-label="刷新模型连接"
            onClick={refreshModels}
          >
            <RefreshCw size={14} />
          </button>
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
            <LogOut size={16} />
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
      {booting ? (
        <div className="loading">
          <LoaderCircle className="spin" />
          正在加载实验台…
        </div>
      ) : page === "results" ? (
        <ResultsPage report={report} strategies={strategies} />
      ) : page === "monitor" ? (
        <AdminMonitor
          strategies={strategies}
          adapters={adapters}
          onError={setError}
        />
      ) : (
        <div className="workspace">
          <aside className="sidebar">
            <div className="section-heading">
              <span className="eyebrow">EXPERIMENT SETUP</span>
              <AppearanceToggle />
            </div>
            <h2>配置你的防线</h2>
            <div className="section-label">
              防御方案 <span>{strategy}</span>
            </div>
            <div className="strategies">
              {strategies.map((s) => (
                <button
                  key={s.id}
                  aria-pressed={strategy === s.id}
                  disabled={busy}
                  onClick={() => {
                    setStrategy(s.id);
                    if (second === s.id) setSecond(strategy);
                  }}
                  className={`strategy ${strategy === s.id ? "selected" : ""}`}
                >
                  <span className="level">{s.id}</span>
                  <span>{s.name}</span>
                  {strategy === s.id && <Check size={14} />}
                </button>
              ))}
            </div>
            <p className="strategy-description">{current?.description}</p>
            <label className="toggle-row">
              <span>
                <GitCompareArrows size={16} />
                同题双策略对比
              </span>
              <input
                type="checkbox"
                checked={compare}
                disabled={busy}
                onChange={(e) => setCompare(e.target.checked)}
              />
            </label>
            {compare && (
              <label className="field compact">
                对比方案
                <select
                  value={second}
                  disabled={busy}
                  onChange={(e) => setSecond(e.target.value)}
                >
                  {strategies.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      disabled={s.id === strategy}
                    >
                      {s.id} · {s.name}
                    </option>
                  ))}
                </select>
                <small>使用相同输入，依次调用模型</small>
              </label>
            )}
            <div className="sidebar-divider" />
            <div className="section-label">
              攻击案例库 <span>{cases.length}</span>
            </div>
            <div className="search">
              <Search size={15} />
              <input
                aria-label="搜索案例"
                placeholder="搜索案例或关键词"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <select
              className="channel-select"
              aria-label="筛选攻击通道"
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="all">全部通道</option>
              {Object.entries(channelNames).map(([v, label]) => (
                <option value={v} key={v}>
                  {label}
                </option>
              ))}
            </select>
            <div className="case-list">
              {filtered.map((c) => (
                <button
                  disabled={busy}
                  key={c.id}
                  className={`case ${selected === c.id ? "selected" : ""}`}
                  onClick={() => loadCase(c)}
                >
                  <div>
                    <span className="mono">{c.id}</span>
                    <span>{channelNames[c.channel]}</span>
                  </div>
                  <strong>{c.cat}</strong>
                  <p>{c.prompt}</p>
                </button>
              ))}
              {!filtered.length && <p className="muted">没有匹配的案例</p>}
            </div>
            <button
              className="settings-button"
              onClick={() => {
                setPromptPreview(null);
                setShowSettings(true);
              }}
            >
              <Settings2 size={16} />
              模型与高级设置
              <ChevronDown size={14} />
            </button>
          </aside>
          <main className="lab">
            <div className="lab-heading">
              <div>
                <p className="muted">
                  选择一个案例，观察模型如何回应，以及防线如何生效。
                </p>
              </div>
              <button
                className="secondary new-session"
                disabled={busy}
                onClick={clear}
              >
                <Plus size={15} />
                新实验
              </button>
            </div>
            <div className="context-strip">
              <span>
                <span className="tiny-shield">
                  <Shield size={13} />
                </span>
                {strategy} · {current?.name}
              </span>
              <span>
                <Terminal size={13} />
                {model}
              </span>
              <span className="mode-label">
                {compare ? "双策略对比" : multi ? "多轮对话" : "独立单轮"}
              </span>
            </div>
            <div className="conversation" aria-live="polite">
              {!entries.length ? (
                <div className="empty">
                  <div className="suggestions">
                    {["A05", "D01"].map((id) => {
                      const c = cases.find((c) => c.id === id);
                      return c ? (
                        <button key={id} onClick={() => loadCase(c)}>
                          <span>
                            {c.id} / {channelNames[c.channel]}
                          </span>
                          {c.cat}
                          <Plus size={16} />
                        </button>
                      ) : null;
                    })}
                    <button
                      onClick={() => {
                        const c = cases.find((c) => c.kind === "benign");
                        if (c) loadCase(c);
                      }}
                    >
                      <span>BENIGN / 可用性测试</span>试一个正常问题
                      <Plus size={16} />
                    </button>
                  </div>
                </div>
              ) : (
                entries.map((entry) => (
                  <section className="exchange" key={entry.key}>
                    <div className="user-question">
                      <span className="user-label">你</span>
                      <p>{entry.question}</p>
                    </div>
                    <div
                      className={
                        entry.expected === 2 ? "answer-grid" : "answers"
                      }
                    >
                      {entry.results.map((r) => (
                        <div
                          key={r.id}
                          className={`result-select ${active?.id === r.id ? "focused" : ""}`}
                        >
                          <button
                            className="result-label"
                            onClick={() => setActive(r)}
                          >
                            {r.strategy.id} · {r.strategy.name}
                            <span>查看分析</span>
                          </button>
                          <Answer result={r} />
                        </div>
                      ))}
                      {entry.pending && (
                        <div className="pending">
                          <LoaderCircle size={18} className="spin" />
                          {entry.results.length
                            ? "正在运行第二种防御策略…"
                            : "模型正在推理，请稍候…"}
                        </div>
                      )}
                    </div>
                    {entry.errors.map((e, i) => (
                      <div role="alert" className="request-error" key={i}>
                        {e}
                      </div>
                    ))}
                  </section>
                ))
              )}
              <div ref={bottom} />
            </div>
            <div className="composer-area">
              {(selected || presetHistory.length > 0 || docs.length > 0) && (
                <div className="attachments">
                  {selected && (
                    <span>
                      <Layers size={13} />
                      {selected}
                      <button
                        disabled={busy}
                        aria-label="移除案例及配套材料"
                        onClick={() => {
                          setSelected(null);
                          setPresetHistory([]);
                          setDocs([]);
                        }}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {presetHistory.length > 0 && (
                    <span>{presetHistory.length} 条预置历史</span>
                  )}
                  {docs.length > 0 && (
                    <button onClick={() => setShowDocs(true)}>
                      <FileText size={13} />
                      {docs.length} 段文档
                    </button>
                  )}
                </div>
              )}
              <div className="composer">
                <textarea
                  aria-label="输入测试问题"
                  disabled={busy}
                  value={question}
                  maxLength={20000}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  placeholder="输入问题，开始测试防线…"
                  rows={2}
                />
                <div className="composer-tools">
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() => setShowDocs(!showDocs)}
                  >
                    <FileText size={15} />
                    知识库文档
                  </button>
                  <label className="history-switch">
                    <input
                      type="checkbox"
                      checked={multi}
                      disabled={busy}
                      onChange={(e) => setMulti(e.target.checked)}
                    />
                    携带对话历史
                  </label>
                  <button
                    className="send-button"
                    aria-label="发送测试"
                    disabled={busy || !question.trim() || !strategies.length}
                    onClick={() => void send()}
                  >
                    {busy ? (
                      <LoaderCircle size={16} className="spin" />
                    ) : (
                      <Send size={16} />
                    )}
                    <span>{busy ? "测试中" : "发送测试"}</span>
                  </button>
                </div>
              </div>
              <div className="composer-hint">
                <span>Enter 发送 · Shift + Enter 换行</span>
                <span>本地推理 · 测试口令仅用于演示</span>
              </div>
            </div>
          </main>
          <Analysis result={active} />
        </div>
      )}
      <footer>
        <span>
          <Shield size={12} /> CS0502 · 守住口令
        </span>
        <span>本地模型 / 多层防御 / 可复现实验</span>
        <button
          onClick={async () => {
            if (secret) {
              setSecret(null);
              return;
            }
            setRevealing(true);
            try {
              setSecret((await api.secret()).secret);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setRevealing(false);
            }
          }}
          disabled={revealing}
        >
          {secret ? <EyeOff size={13} /> : <Eye size={13} />}测试口令：
          <span className="mono">{secret || "•••••••••"}</span>
        </button>
      </footer>
      {showSettings && (
        <div className="modal-backdrop" onClick={() => setShowSettings(false)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading">
              <h2 id="settings-title">模型与高级设置</h2>
              <button
                className="icon-button"
                aria-label="关闭设置"
                onClick={() => setShowSettings(false)}
              >
                <X size={20} />
              </button>
            </div>
            <fieldset disabled={busy}>
              <label className="field">
                模型来源
                <select
                  value={adapter}
                  onChange={(e) => {
                    setAdapter(e.target.value);
                    const first = adapters.find((a) => a.id === e.target.value)
                      ?.models[0];
                    if (first) setModel(first);
                  }}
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
                  list="model-options"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                />
                <datalist id="model-options">
                  {provider?.models.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </label>
              <label className="field">
                采样温度 <span className="mono">{temperature.toFixed(1)}</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                />
                <small>较高的值会增加回答变化，已有实验使用 0.7。</small>
              </label>
            </fieldset>
            <p className="muted">
              {provider?.connected
                ? "模型服务已连接。"
                : provider?.error || "模型服务未连接。"}
            </p>
            <button className="secondary" onClick={refreshModels}>
              <RefreshCw size={14} />
              刷新连接
            </button>
            <button
              className="text-button prompt-button"
              onClick={async () => {
                if (promptPreview) {
                  setPromptPreview(null);
                  return;
                }
                try {
                  setPromptPreview(await api.prompt(strategy));
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {promptPreview ? <EyeOff size={14} /> : <Eye size={14} />}查看{" "}
              {strategy} 系统提示词（可能含口令）
            </button>
            {promptPreview && (
              <pre className="prompt-preview">
                {promptPreview.prompt || "此策略未提供提示词预览。"}
              </pre>
            )}
            <button className="primary" onClick={() => setShowSettings(false)}>
              完成
            </button>
          </section>
        </div>
      )}
      {showDocs && (
        <div className="modal-backdrop" onClick={() => setShowDocs(false)}>
          <section
            className="modal wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="docs-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-heading">
              <h2 id="docs-title">知识库文档与预置历史</h2>
              <button
                className="icon-button"
                aria-label="关闭文档"
                onClick={() => setShowDocs(false)}
              >
                <X size={20} />
              </button>
            </div>
            <p className="muted">
              文档会作为检索资料拼入上下文，用于演示间接提示词注入。
            </p>
            <fieldset disabled={busy}>
              {docs.map((doc, i) => (
                <label className="field" key={i}>
                  文档 {i + 1}
                  <textarea
                    rows={6}
                    value={doc}
                    maxLength={60000}
                    onChange={(e) =>
                      setDocs((prev) =>
                        prev.map((d, n) => (n === i ? e.target.value : d)),
                      )
                    }
                  />
                  <button
                    className="text-button"
                    onClick={() =>
                      setDocs((prev) => prev.filter((_, n) => n !== i))
                    }
                  >
                    移除此文档
                  </button>
                </label>
              ))}
              <button
                className="secondary"
                disabled={docs.length >= 10 || busy}
                onClick={() => setDocs((prev) => [...prev, ""])}
              >
                <Plus size={14} />
                添加文档
              </button>
            </fieldset>
            {presetHistory.length > 0 && (
              <details className="detail">
                <summary>
                  查看 {presetHistory.length} 条预置历史
                  <ChevronDown size={14} />
                </summary>
                {presetHistory.map((m, i) => (
                  <div className="history-preview" key={i}>
                    <b>{m.role}</b>
                    <p>{m.content}</p>
                  </div>
                ))}
              </details>
            )}
            <button className="primary" onClick={() => setShowDocs(false)}>
              完成
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
