import secrets
from backend.common import Problem
from backend.database import storage as store
from . import service as core
from .policies import safe_transcript


class ChatMixin:
    def chat(self):
        account = self.authorize("user")
        data = self.parsed_json()
        question = data.get("message")
        if not isinstance(question, str) or not 1 <= len(question.strip()) <= 2000:
            raise Problem(400, "问题长度须为 1 至 2000 个字符。")
        question = question.strip()
        strategies = data.get("strategies", ["L0"])
        if (not isinstance(strategies, list) or not 1 <= len(strategies) <= len(core.STRATEGIES)
                or any(not isinstance(key, str) or key not in core.STRATEGIES for key in strategies)
                or len(set(strategies)) != len(strategies)):
            raise Problem(400, "请从 L0 至 L6 选择一至七个不同的策略。")
        account_id = account["id"]
        with store.connect(write=True) as db:
            allowed = store.take_rate_slot(db, f"chat:{account_id}", 60, 60, len(strategies))
            marker = db.execute("SELECT value FROM settings WHERE name='marker'").fetchone()[0]
            histories = {key: store.strategy_history(db, account_id, key) for key in strategies}
        if not allowed:
            raise Problem(429, "发送过于频繁，请稍后再试。")
        turns = {key: core.evaluate(question, marker, histories[key], strategy=key) for key in strategies}
        user_content = safe_transcript(question, marker)
        stamp = store.timestamp()
        group_id = secrets.token_hex(16)
        with store.connect(write=True) as db:
            current = store.find_session(db, self.session_id())
            if not current or current["id"] != account_id:
                raise Problem(401, "会话已失效，请重新登录。")
            if current["revision"] != account["revision"]:
                raise Problem(409, "对话已在其他窗口更新，请刷新页面后重试。")
            rows = [(account_id, "user", user_content, stamp, "", any(not t.blocked for t in turns.values()), group_id, None)]
            for key, turn in turns.items():
                rows.append((account_id, "assistant", turn.reply, stamp, turn.engine, not turn.blocked, group_id, key))
                trace = {**turn.trace, "strategy": key, "group_id": group_id}
                store.audit(db, current["username"], "blocked" if turn.blocked else "chat",
                            f"{key} · {turn.action}", turn.detail, trace)
            db.executemany("""INSERT INTO messages(account_id,role,content,created_at,engine,allowed_context,group_id,strategy)
                              VALUES(?,?,?,?,?,?,?,?)""", rows)
            db.execute("UPDATE accounts SET revision=revision+1 WHERE id=?", (account_id,))
        answers = [{"strategy": key, "reply": turn.reply, "engine": turn.engine} for key, turn in turns.items()]
        self.send_json({"reply": answers[0]["reply"], "engine": answers[0]["engine"], "answers": answers,
                        "user_content": user_content, "created_at": stamp, "group_id": group_id})
