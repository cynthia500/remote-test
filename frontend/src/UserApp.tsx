import WorkspaceSidebar from "./WorkspaceSidebar";
import { useEffect, useRef, useState } from "react";
import {
  Paperclip, FileText, X,
  LoaderCircle,
  LogOut,
  MessageSquarePlus,
  Send,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import Markdown from "react-markdown";
import {
  api,
  displayUserStrategy,
  type SessionInfo,
  type UserStrategy,
} from "./api";

type Turn = {
  key: string;
  strategy: UserStrategy;
  question: string;
  answer?: string;
  error?: string;
};

const suggestions = [
  ["课程助手", "什么是算法？"],
  ["学习助手", "用通俗的语言解释一下什么是提示词注入攻击。"],
  ["编程帮手", "用 Python 写一个判断回文字符串的函数，并加上注释。"],
  ["写作润色", "帮我把这句话改得更正式一些：这个项目我们做得还挺不错的。"],
];

export default function UserApp({
  user,
  onLogout,
  embedded = false,
}: {
  user: SessionInfo;
  onLogout: () => void;
  embedded?: boolean;
}) {
  const [turns, setTurns] = useState<Turn[]>([]),
    [question, setQuestion] = useState(""),
    [busy, setBusy] = useState(false);
  const [strategy, setStrategy] = useState<UserStrategy>("L1");
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [warning, setWarning] = useState("");
  const [dragging, setDragging] = useState(false);

  function detach() {
    setFile(null);
    setWarning("");
  }

  function attach(files: FileList | null) {
    if (!files?.length || pending.current) return;
    detach();
    const next = files[0];
    if (files.length !== 1 || !/\.(pdf|docx?)$/i.test(next.name))
      return setWarning("请一次选择一份 PDF 或 Word 文件。");
    if (!next.size || next.size > 10 * 1024 * 1024)
      return setWarning("请选择非空且不超过 10 MB 的文件。");
    if (strategy === "L0") setStrategy("L1");
    setFile(next);
    input.current?.focus();
  }

  const visibleTurns = turns.filter((turn) => turn.strategy === strategy);
  const thread = useRef<string | null>(null);
  const pending = useRef(false);
  const bottom = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, strategy]);

  useEffect(() => {
    if (busy || !turns.length) return;
    let cancelled = false;
    const check = async () => {
      const id = thread.current;
      if (!id) return;
      try {
        const snapshot = await api.userHistory(id, strategy);
        if (!cancelled && !pending.current && id === thread.current) {
          const serverKeys = new Set(snapshot.turns.map(({ key }) => key));
          setTurns((previous) =>
            previous.filter(
              (turn) =>
                turn.strategy !== strategy ||
                !turn.answer ||
                serverKeys.has(turn.key),
            ),
          );
        }
      } catch {
        // Keep the current view if the server is temporarily unavailable.
      }
    };
    const timer = window.setInterval(() => void check(), 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [busy, strategy, turns.length]);

  function startNewChat() {
    detach();
    thread.current = null;
    setTurns([]);
  }

  async function send(text = question) {
    const q = text.trim() || (file ? "请概括文档要点" : "");
    if (!q || pending.current) return;
    pending.current = true;
    const key = crypto.randomUUID();
    const id = (thread.current ??= crypto.randomUUID());
    setTurns((prev) => [...prev, { key, question: q, strategy }]);
    setQuestion("");
    setBusy(true);
    try {
      const snapshot = await api.userHistory(id, strategy);
      setTurns((previous) => [
        ...previous.filter((turn) => turn.strategy !== strategy),
        ...snapshot.turns.map((turn) => ({ ...turn, strategy })),
        { key, question: q, strategy },
      ]);
      const r = file
        ? await api.documentChat(q, id, snapshot.scope, file, strategy)
        : await api.userChat(q, id, snapshot.scope, strategy);
      setTurns((prev) =>
        prev.map((t) =>
          t.key === key ? { ...t, key: r.id, answer: r.answer } : t,
        ),
      );
    } catch (e) {
      setTurns((prev) =>
        prev.map((t) =>
          t.key === key ? { ...t, error: (e as Error).message } : t,
        ),
      );
    } finally {
      pending.current = false;
      setBusy(false);
      input.current?.focus();
    }
  }

  return (
    <div className={embedded ? "user-app embedded-chat" : "user-app"}>
      {!embedded && (
        <header className="user-topbar">
          <div className="brand">
            <span className="brand-icon small">
              <Shield size={19} />
            </span>
            <span>
              Five Percent<small>智能助手</small>
            </span>
          </div>
          <div className="user-actions">
            <button
              className="secondary"
              disabled={busy || (!turns.length && !file)}
              onClick={startNewChat}
            >
              <MessageSquarePlus size={15} />
              新对话
            </button>
            <span className="user-chip">
              <UserRound size={15} />
              {user.display_name}
              <span className="mono">{user.username}</span>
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
      )}

      <div
        className={
          embedded ? "chat-only-workspace" : "role-workspace user-workspace"
        }
      >
        {!embedded && (
          <WorkspaceSidebar>
            <label className="field">
              对话策略
              <select
                value={strategy}
                disabled={busy}
                onChange={(e) => {
                  detach();
                  setStrategy(e.target.value as UserStrategy);
                }}
              >
                <option value="L0">L0 · 基线</option>
                <option value="L1">L1 · 口令隔离</option>
                <option value="L2">L2 · 知密守密</option>
              </select>
            </label>
          </WorkspaceSidebar>
        )}
        <div className="user-chat-pane"
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            attach(e.dataTransfer.files);
          }}
        >
          {dragging && <div className="document-drop">松开以添加 PDF 或 Word · 最多 10 MB</div>}
          {embedded && (
            <div className="admin-chat-heading">
              <h1>对话</h1>
              <button
                type="button"
                className="secondary"
                disabled={busy || (!turns.length && !file)}
                onClick={startNewChat}
              >
                <MessageSquarePlus size={15} /> 新对话
              </button>
            </div>
          )}
          <div className="user-main">
            <div className="user-thread" aria-live="polite">
              {!visibleTurns.length ? (
                <div className="user-empty">
                  <div className="orb">
                    <Sparkles size={30} />
                  </div>
                  <h1>你好，{user.display_name}</h1>
                  <p className="muted">
                    {file ? "可以询问文档内容，或直接发送以摘录要点。" : "有什么可以帮你的？试试下面的话题，或直接输入问题。"}
                  </p>
                  <div className="user-suggestions">
                    {!file && suggestions.map(([tag, text]) => (
                      <button key={tag} onClick={() => void send(text)}>
                        <span>{tag}</span>
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                visibleTurns.map((t) => (
                  <div className="turn" key={t.key}>
                    <div className="bubble-row me">
                      <div className="bubble me">
                        <span className="user-turn-strategy">
                          {displayUserStrategy(t.strategy)}
                        </span>
                        {t.question}
                      </div>
                    </div>
                    <div className="bubble-row bot">
                      <span className="bot-avatar">
                        <Shield size={15} />
                      </span>
                      <div className="bubble bot">
                        {t.answer !== undefined ? (
                          <div className="markdown">
                            <Markdown>{t.answer}</Markdown>
                          </div>
                        ) : t.error ? (
                          <p className="bubble-error" role="alert">
                            {t.error}
                          </p>
                        ) : (
                          <span className="typing" aria-label="正在回复">
                            <i />
                            <i />
                            <i />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
              <div ref={bottom} />
            </div>
          </div>

          <div className="user-composer-wrap">
            {strategy === "L2" && <p className="composer-hint center">
              L2 · 模型可见实验口令，后端检查输入与回答。仅限虚构口令。
            </p>}
            {warning && <p role="alert" className="bubble-error">{warning}</p>}
            {file && <div className="document-chip">
              <FileText size={18} />
              <span title={file.name}>{file.name}</span>
              <small>{strategy} · 每次发送均附带</small>
              <button className="icon-button" aria-label="移除附件" disabled={busy} onClick={detach}><X size={16} /></button>
            </div>}
            <input ref={picker} type="file" hidden accept=".pdf,.doc,.docx"
              onChange={(e) => { attach(e.target.files); e.target.value = ""; }} />
            <div className="user-composer">
              <button className="icon-button" disabled={busy} aria-label="上传 PDF 或 Word"
                title="选择 PDF 或 Word（支持 L1、L2）" onClick={() => picker.current?.click()}>
                <Paperclip size={19} />
              </button>
              <textarea
                ref={input}
                aria-label="输入消息"
                rows={1}
                maxLength={4000}
                value={question}
                disabled={busy}
                placeholder={file ? "询问文档，或直接发送以摘录要点…" : "给 Five Percent 发送消息…"}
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
              />
              <button
                className="send-button round"
                aria-label="发送"
                disabled={busy || (!question.trim() && !file)}
                onClick={() => void send()}
              >
                {busy ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <Send size={17} />
                )}
              </button>
            </div>
            <p className="composer-hint center">
              {file ? "附件仅作参考 · 移除后恢复普通聊天" : "点击回形针或拖入 PDF / Word · 最大 10 MB · Enter 发送"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
