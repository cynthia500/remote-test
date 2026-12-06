import { useState, type FormEvent } from "react";
import { api } from "./api";

export default function AdminDataPanel({
  onResultsCleared,
}: {
  onResultsCleared: () => void;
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
    if (busy || secret.trim().length < 6) return;
    void run(async () => {
      await api.updateExperimentSecret(secret.trim());
      setSecret("");
    }, "实验口令已更新，下一次请求将使用新口令。");
  }

  function clearResults() {
    if (busy || !window.confirm("清除当前服务会话中的实验统计？")) return;
    void run(async () => {
      await api.clearExperimentResults();
      onResultsCleared();
    }, "已清除当前服务会话的实验统计。");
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
        <p className="muted">用于本地演示，服务重启后恢复默认。</p>
        <form onSubmit={saveSecret}>
          <label className="field">
            新实验口令
            <input
              type="password"
              autoComplete="off"
              minLength={6}
              maxLength={128}
              required
              disabled={busy}
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={busy || secret.trim().length < 6}
          >
            更新口令
          </button>
        </form>
      </section>
      <section className="panel-card">
        <h2>清理记录</h2>
        <div className="admin-data-action">
          <div>
            <b>实验数据</b>
            <p className="muted">
              清空当前服务显示的实验统计，重启后从仓库数据恢复。
            </p>
          </div>
          <button
            className="secondary"
            type="button"
            disabled={busy}
            onClick={clearResults}
          >
            清除实验数据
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
