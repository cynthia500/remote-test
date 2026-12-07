import { useState, type FormEvent } from "react";
import { api } from "./api";

export default function AdminDataPanel({

}: {
  onResultsCleared?: () => void;
}) {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      await action();
      setNotice({ text: success, error: false });
    } catch (error) {
      setNotice({ text: (error as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  function saveSecret(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || secret.trim().length < 8) return;
    void run(async () => {
      await api.updateExperimentSecret(secret.trim());
      setSecret("");
    }, "实验口令已更新，下一次请求将使用新口令。");
  }

  function purgeHistory() {
    if (busy || !window.confirm("清理闲置超过保留期的会话历史？")) return;
    void run(async () => {
      await api.purgeHistory();

    }, "已按保留策略清理过期会话历史。");
  }

  function clearLogs() {
    if (busy || !window.confirm("永久清除当前服务中的全部会话日志？")) return;
    void run(api.clearLogs, "已清除全部会话日志。");
  }

  return (
    <div className="monitor admin-data-panel">
      <header className="monitor-heading">
        <h1>后台设置</h1>
      </header>
      <section className="panel-card">
        <h2>实验口令</h2>
        <p className="muted">口令保存在本机，重启后仍保留；修改后会开启新一轮会话。</p>
        <form onSubmit={saveSecret}>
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
      <section className="panel-card">
        <h2>清理记录</h2>
        <div className="admin-data-action">
          <div>
            <b>会话历史</b>
            <p className="muted">
              按后端保留策略清理过期会话历史，默认保留 24 小时。
            </p>
          </div>
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={purgeHistory}
          >
            清理过期历史
          </button>
        </div>
        <div className="admin-data-action">
          <div>
            <b>会话日志</b>
            <p className="muted">
              清除本机服务中已经记录的用户和管理员会话日志。
            </p>
          </div>
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={clearLogs}
          >
            清除日志
          </button>
        </div>
      </section>
      {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
    </div>
  );
}
