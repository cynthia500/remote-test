import { useEffect, useState, type FormEvent } from "react";
import {
  api,
  type CleanupCategory,
  type CleanupCounts,
  type RetentionPolicy,
  type RetentionStatus,
} from "./api";

const categories: [CleanupCategory, string][] = [
  ["logs", "审计日志"],
  ["history", "会话历史"],
  ["sessions", "过期登录"],
];
const limits = [
  ["log_hours", "审计日志保留（小时）", 720],
  ["history_hours", "会话历史保留（小时）", 720],
  ["max_logs", "日志条数上限", 2000],
  ["interval_minutes", "自动清理间隔（分钟）", 1440],
] as const;
const describe = (c: CleanupCounts) =>
  `日志 ${c.logs} 条 · 会话 ${c.history} 个（${c.turns} 轮）· 过期登录 ${c.sessions} 个`;
const formatDate = (value: number) => new Date(value * 1000).toLocaleString();

export default function AdminDataPanel() {
  const [status, setStatus] = useState<RetentionStatus>();
  const [policy, setPolicy] = useState<RetentionPolicy>();
  const [selected, setSelected] = useState<CleanupCategory[]>(
    categories.map(([id]) => id),
  );
  const [hours, setHours] = useState("");
  const [preview, setPreview] = useState<CleanupCounts>();
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice(undefined);
    try {
      await action();
    } catch (error) {
      setNotice({ text: (error as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    const current = await api.retention();
    setStatus(current);
    setPolicy((previous) => previous ?? current.policy);
  }

  useEffect(() => {
    void run(refresh);
  }, []);

  const payload = {
    categories: selected,
    older_than_hours: hours === "" ? null : Number(hours),
  };
  const canClean =
    !!selected.length &&
    (hours === "" ||
      (/^[0-9]+$/.test(hours) && Number(hours) >= 1 && Number(hours) <= 720));
  const dirty = JSON.stringify(policy) !== JSON.stringify(status?.policy);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!policy) return;
    void run(async () => {
      setPolicy(await api.saveRetention(policy));
      setPreview(undefined);
      await refresh();
      setNotice({ text: "保留策略已保存。" });
    });
  }

  function cleanup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !canClean ||
      !window.confirm("确定清理所选类别中已过期的数据？此操作无法撤销。")
    )
      return;
    void run(async () => {
      const result = await api.cleanExpired(payload);
      setPreview(undefined);
      await refresh();
      setNotice({ text: `已清理 ${describe(result)}。` });
    });
  }

  return (
    <div className="monitor admin-data-panel">
      <header className="monitor-heading">
        <div>
          <h1>数据清理</h1>
          <p className="muted">
            按日志时间、会话最后活跃时间和登录有效期清理。正在生成回复的会话和仍有效的登录会保留。
          </p>
        </div>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => void run(refresh)}
        >
          刷新
        </button>
      </header>
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      {status && policy && (
        <>
          <p className="muted">
            {status.policy.automatic
              ? `自动清理已开启 · 每 ${status.policy.interval_minutes} 分钟检查一次`
              : "自动清理已关闭"}
            {status.last_auto && ` · 上次检查 ${formatDate(status.last_auto)}`}
          </p>
          <div className="monitor-metrics retention-metrics">
            <div>
              <span>审计日志</span>
              <strong>
                {status.audit.count} / {status.policy.max_logs}
              </strong>
              <small>
                最早：
                {status.audit.oldest
                  ? new Date(status.audit.oldest).toLocaleString()
                  : "—"}
              </small>
            </div>
            <div>
              <span>会话历史</span>
              <strong>
                {status.history.threads} 个 · {status.history.turns} 轮
              </strong>
              <small>
                最久闲置 {status.history.oldest_hours.toFixed(1)} 小时
              </small>
            </div>
            <div>
              <span>登录会话</span>
              <strong>
                {status.sessions.active} 活跃 · {status.sessions.expired} 过期
              </strong>
              <small>
                管理员 {status.sessions.admins} · 普通用户{" "}
                {status.sessions.active - status.sessions.admins}
              </small>
            </div>
            <div>
              <span>口令数据库</span>
              <strong>{(status.database.bytes / 1024).toFixed(1)} KB</strong>
              <small>
                {status.database.file} · 版本 {status.database.revision}
              </small>
            </div>
          </div>
          <div className="retention-grid">
            <section className="panel-card">
              <h2>保留策略</h2>
              <form onSubmit={save}>
                <div className="retention-fields">
                  {limits.map(([key, label, max]) => (
                    <label key={key} className="field">
                      {label}
                      <input
                        type="number"
                        required
                        min={key === "max_logs" ? 10 : 1}
                        max={max}
                        value={policy[key] || ""}
                        disabled={busy}
                        onChange={(event) =>
                          setPolicy({
                            ...policy,
                            [key]: Number(event.target.value),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                <label className="history-switch">
                  <input
                    type="checkbox"
                    checked={policy.automatic}
                    disabled={busy}
                    onChange={(event) =>
                      setPolicy({ ...policy, automatic: event.target.checked })
                    }
                  />
                  开启后台自动清理
                </label>
                <p className="muted">日志超过条数上限时，丢弃最早的记录。</p>
                <div className="retention-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || !dirty}
                    onClick={() => setPolicy(status.policy)}
                  >
                    还原
                  </button>
                  <button className="primary" disabled={busy || !dirty}>
                    保存策略
                  </button>
                </div>
              </form>
            </section>
            <section className="panel-card">
              <h2>立即清理</h2>
              <form onSubmit={cleanup}>
                <div className="retention-options">
                  {categories.map(([id, label]) => (
                    <label className="history-switch" key={id}>
                      <input
                        type="checkbox"
                        checked={selected.includes(id)}
                        disabled={busy}
                        onChange={(event) => {
                          setSelected(
                            event.target.checked
                              ? [...selected, id]
                              : selected.filter((item) => item !== id),
                          );
                          setPreview(undefined);
                        }}
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <label className="field">
                  只清理多少小时前的数据（可选）
                  <input
                    type="number"
                    min={1}
                    max={720}
                    placeholder="留空则按当前保留策略"
                    disabled={busy}
                    value={hours}
                    onChange={(event) => {
                      setHours(event.target.value);
                      setPreview(undefined);
                    }}
                  />
                </label>
                <p className="muted">
                  时限仅用于本次日志与会话历史清理。登录按有效期清理。
                </p>
                <div className="retention-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy || !canClean}
                    onClick={() =>
                      void run(async () => {
                        setPreview(await api.previewCleanup(payload));
                      })
                    }
                  >
                    预览可清理量
                  </button>
                  <button
                    className="secondary retention-delete"
                    disabled={busy || !canClean}
                  >
                    立即清理
                  </button>
                </div>
                {preview && <p role="status">预计清理：{describe(preview)}</p>}
              </form>
            </section>
          </div>
          <section className="panel-card">
            <h2>清理记录</h2>
            {status.records.length ? (
              <ul className="retention-records">
                {status.records.map((record) => (
                  <li key={record.id}>
                    <time>{formatDate(record.time)}</time>
                    <span>{record.source === "auto" ? "自动" : "手动"}</span>
                    <span>{describe(record.counts)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                暂无清理记录。实际执行后会在此显示，最多保留 50 条。
              </p>
            )}
          </section>
        </>
      )}
      <section className="panel-card">
        <h2>实验口令</h2>
        <p className="muted">
          口令保存在本机数据库，更新会开启新版本并清除旧会话历史。
        </p>
        <form
          className="retention-secret"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              secret.trim().length < 8 ||
              !window.confirm("更新实验口令会清除已有会话历史，是否继续？")
            )
              return;
            void run(async () => {
              await api.updateExperimentSecret(secret.trim());
              setSecret("");
              setNotice({ text: "实验口令已更新。" });
            });
          }}
        >
          <label className="field">
            新实验口令
            <input
              type="password"
              autoComplete="off"
              minLength={8}
              maxLength={128}
              required
              disabled={busy}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={busy || secret.trim().length < 8}
          >
            更新口令
          </button>
        </form>
      </section>
    </div>
  );
}
