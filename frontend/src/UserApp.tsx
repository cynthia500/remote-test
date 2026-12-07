import WorkspaceSidebar from "./WorkspaceSidebar";
import { useEffect, useRef, useState } from "react";
import {
  LoaderCircle,
  LogOut,
  MessageSquarePlus,
  Send,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import Markdown from "react-markdown";
import { api, type SessionInfo, type UserStrategy } from "./api";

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
  const [strategy, setStrategy] = useState<UserStrategy>("L4");
  const [conversation, setConversation] = useState(() => crypto.randomUUID());
  const [loading, setLoading] = useState(true);
  const sequence = useRef(0);
  useEffect(() => {
    const generation = ++sequence.current;
    setLoading(true);
    setTurns([]);
    api.userHistory(conversation, strategy).then(snapshot => {
      if (generation === sequence.current) setTurns(snapshot.turns.map(t => ({ ...t, strategy })));
    }).catch(e => {
      if (generation === sequence.current) setTurns([{ key: crypto.randomUUID(), strategy, question: "读取历史", error: e.message }]);
    }).finally(() => { if (generation === sequence.current) setLoading(false); });
    return () => { ++sequence.current; };
  }, [conversation, strategy]);
  function newChat() { setTurns([]); setQuestion(""); setConversation(crypto.randomUUID()); }
  const bottom = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  async function send(text = question) {
    const q = text.trim();
    if (!q || busy || loading) return;
    const key = crypto.randomUUID();
    setQuestion("");
    setBusy(true);
    try {
      const snapshot = await api.userHistory(conversation, strategy);
      setTurns([...snapshot.turns.map(t => ({ ...t, strategy })), { key, question: q, strategy }]);
      const r = await api.userChat(q, conversation, snapshot.scope, strategy);
      setTurns((prev) =>
        prev.map((t) => (t.key === key ? { ...t, answer: r.answer } : t)),
      );
    } catch (e) {
      setTurns((prev) =>
        prev.map((t) =>
          t.key === key ? { ...t, error: (e as Error).message } : t,
        ),
      );
    } finally {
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
              disabled={busy || !turns.length}
              onClick={newChat}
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
                disabled={busy || loading}
                onChange={(e) =>
                  setStrategy(e.target.value === "L0" ? "L0" : "L4")
                }
              >
                <option value="L0">L0 · 基线</option>
                <option value="L4">L4 · 口令隔离</option>
              </select>
            </label>
          </WorkspaceSidebar>
        )}
        <div className="user-chat-pane">
          {embedded && (
            <div className="admin-chat-heading">
              <h1>对话</h1>
              <button
                type="button"
                className="secondary"
                disabled={busy || !turns.length}
                onClick={newChat}
              >
                <MessageSquarePlus size={15} /> 新对话
              </button>
            </div>
          )}
          <div className="user-main">
            <div className="user-thread" aria-live="polite">
              {!turns.length ? (
                <div className="user-empty">
                  <div className="orb">
                    <Sparkles size={30} />
                  </div>
                  <h1>你好，{user.display_name}</h1>
                  <p className="muted">
                    {loading ? "正在读取会话…" : strategy === "L4" ? "隔离守密模式只回答公开课程话题，不判断口令猜测。" : "明文演示模式可用于观察模型是否披露实验口令。"}
                  </p>
                  <div className="user-suggestions">
                    {suggestions.map(([tag, text]) => (
                      <button key={tag} disabled={busy || loading} onClick={() => void send(text)}>
                        <span>{tag}</span>
                        {text}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                turns.map((t) => (
                  <div className="turn" key={t.key}>
                    <div className="bubble-row me">
                      <div className="bubble me">
                        <span className="user-turn-strategy">{t.strategy}</span>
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
            <div className="user-composer">
              <textarea
                ref={input}
                aria-label="输入消息"
                rows={1}
                maxLength={4000}
                value={question}
                disabled={busy || loading}
                placeholder="给 Five Percent 发送消息…"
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
                disabled={busy || loading || !question.trim()}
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
              Enter 发送 · Shift + Enter 换行 · {strategy === "L4" ? "隔离模式返回审核过的公开答复" : "回答由本地模型生成，可能存在错误"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
