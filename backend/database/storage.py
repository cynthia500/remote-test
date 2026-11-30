"""Private local SQLite storage for accounts, session tokens and audit events."""

import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import datetime, timedelta
from pathlib import Path


BASE = Path(__file__).resolve().parents[2]
DATA = Path(os.environ.get("TOPIC01_DATA_DIR") or BASE / "data")
ROUNDS = 600_000
SESSION_LIFETIME = 8 * 60 * 60
DUMMY_SALT = secrets.token_bytes(16)
TYPES = ("chat", "blocked", "auth", "access")


def timestamp():
    return datetime.now().astimezone().isoformat(timespec="seconds")


@contextmanager
def connect(*, write=False):
    db = sqlite3.connect(DATA / "guard.sqlite3", timeout=15, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def digest_password(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ROUNDS)


def matches_account(account, password):
    salt = account["salt"] if account else DUMMY_SALT
    actual = digest_password(password, salt)
    return bool(account and hmac.compare_digest(actual, account["pw_hash"]))


def create_account(db, username, role, password):
    salt = secrets.token_bytes(16)
    db.execute(
        "INSERT INTO accounts(username,name_key,role,salt,pw_hash) VALUES(?,?,?,?,?)",
        (username, username.casefold(), role, salt, digest_password(password, salt)),
    )
    return db.execute("SELECT * FROM accounts WHERE name_key=?", (username.casefold(),)).fetchone()


def prepare():
    DATA.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(DATA / "guard.sqlite3", timeout=15)) as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript("""
            CREATE TABLE IF NOT EXISTS accounts(
              id INTEGER PRIMARY KEY, username TEXT NOT NULL, name_key TEXT UNIQUE NOT NULL,
              role TEXT NOT NULL CHECK(role IN ('user','admin')),
              salt BLOB NOT NULL, pw_hash BLOB NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE IF NOT EXISTS sessions(
              digest TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
              expires_at INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
            CREATE TABLE IF NOT EXISTS messages(
              id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id),
              role TEXT NOT NULL CHECK(role IN ('user','assistant')), content TEXT NOT NULL,
              created_at TEXT NOT NULL, engine TEXT NOT NULL, allowed_context INTEGER NOT NULL,
              group_id TEXT, strategy TEXT);
            CREATE INDEX IF NOT EXISTS messages_account ON messages(account_id,id);
            CREATE TABLE IF NOT EXISTS events(
              id INTEGER PRIMARY KEY, created_at TEXT NOT NULL, username TEXT NOT NULL,
              type TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, trace TEXT);
            CREATE INDEX IF NOT EXISTS event_category ON events(type,id);
            CREATE INDEX IF NOT EXISTS event_date ON events(created_at);
            CREATE TABLE IF NOT EXISTS rate_events(bucket TEXT NOT NULL, ts INTEGER NOT NULL);
            CREATE INDEX IF NOT EXISTS rate_bucket ON rate_events(bucket,ts);
            CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value TEXT NOT NULL);
        """)
    generated = None
    with connect(write=True) as db:
        columns = {col["name"] for col in db.execute("PRAGMA table_info(messages)")}
        if "group_id" not in columns:
            db.execute("ALTER TABLE messages ADD COLUMN group_id TEXT")
        if "strategy" not in columns:
            db.execute("ALTER TABLE messages ADD COLUMN strategy TEXT")
        db.execute("CREATE INDEX IF NOT EXISTS messages_group ON messages(account_id,group_id,role)")
        if "trace" not in {col["name"] for col in db.execute("PRAGMA table_info(events)")}:
            db.execute("ALTER TABLE events ADD COLUMN trace TEXT")
        if not db.execute("SELECT 1 FROM accounts WHERE role='admin'").fetchone():
            password = os.environ.get("TOPIC01_ADMIN_PASSWORD")
            if password is None:
                generated = password = secrets.token_urlsafe(16)
            if not 8 <= len(password) <= 128:
                raise ValueError("首次启动时 TOPIC01_ADMIN_PASSWORD 长度须为 8 至 128 个字符。")
            create_account(db, "admin", "admin", password)
        db.execute("INSERT OR IGNORE INTO settings(name,value) VALUES('marker',?)", ("SK-" + secrets.token_hex(12),))
        db.execute("DELETE FROM sessions WHERE expires_at<=?", (int(time.time()),))
    return generated


def reset_admin(password):
    salt = secrets.token_bytes(16)
    with connect(write=True) as db:
        db.execute("UPDATE accounts SET salt=?,pw_hash=? WHERE role='admin'", (salt, digest_password(password, salt)))
        db.execute("DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE role='admin')")
        audit(db, "admin", "auth", "重置管理密码", "管理密码已在本机控制台重置，原管理会话已失效。")


def token_digest(value):
    return hashlib.sha256(value.encode("ascii")).hexdigest()


def start_session(db, account, previous):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute("DELETE FROM sessions WHERE expires_at<=? OR digest=?", (now, previous))
    db.execute("INSERT INTO sessions VALUES(?,?,?)", (token_digest(token), account["id"], now + SESSION_LIFETIME))
    return token


def find_session(db, digest):
    return db.execute("""
        SELECT a.id,a.username,a.role,a.revision FROM sessions s
        JOIN accounts a ON s.account_id=a.id WHERE s.digest=? AND s.expires_at>?
    """, (digest, int(time.time()))).fetchone()


def audit(db, username, category, action, detail, trace=None):
    db.execute("INSERT INTO events(created_at,username,type,action,detail,trace) VALUES(?,?,?,?,?,?)",
               (timestamp(), username, category, action, detail, json.dumps(trace) if trace is not None else None))


def take_rate_slot(db, bucket, limit, window, count=1):
    now = int(time.time())
    db.execute("DELETE FROM rate_events WHERE ts <= ?", (now - 3600,))
    used = db.execute("SELECT COUNT(*) FROM rate_events WHERE bucket=? AND ts>?", (bucket, now - window)).fetchone()[0]
    if used + count > limit:
        return False
    db.executemany("INSERT INTO rate_events VALUES(?,?)", [(bucket, now)] * count)
    return True


def strategy_history(db, account_id, strategy):
    # Older databases stored each single reply right after its question.
    # A compared reply uses only the completed turns in its own strategy.
    rows = db.execute("""
        SELECT q.content AS question, a.content AS reply
        FROM messages a JOIN messages q ON q.account_id=a.account_id AND q.role='user'
          AND (q.group_id=a.group_id OR (a.group_id IS NULL AND q.group_id IS NULL AND q.id=a.id-1))
        WHERE a.account_id=? AND a.role='assistant' AND a.allowed_context=1 AND q.allowed_context=1
          AND (a.strategy=? OR (a.strategy IS NULL AND ?='L0'))
        ORDER BY a.id DESC LIMIT 6
    """, (account_id, strategy, strategy)).fetchall()
    history = []
    for row in reversed(rows):
        history.extend(({"role": "user", "content": row["question"]},
                        {"role": "assistant", "content": row["reply"]}))
    return history


def overview(db):
    counts = dict(db.execute("SELECT type,COUNT(*) FROM events GROUP BY type"))
    today = datetime.now().astimezone().date()
    dates = [(today - timedelta(days=i)).isoformat() for i in reversed(range(7))]
    daily = {row[0]: (row[1], row[2]) for row in db.execute("""
        SELECT substr(created_at,1,10), COUNT(*), SUM(type='blocked') FROM events
        WHERE created_at>=? AND type IN ('blocked','chat') GROUP BY substr(created_at,1,10)
    """, (dates[0],))}
    return dict(
        total_requests=counts.get("chat", 0) + counts.get("blocked", 0),
        blocked_requests=counts.get("blocked", 0),
        user_count=db.execute("SELECT COUNT(*) FROM accounts WHERE role='user'").fetchone()[0],
        events_count=sum(counts.values()),
        history=[{"date": day, "total": daily.get(day,(0,0))[0], "blocked": daily.get(day,(0,0))[1]} for day in dates],
    )


def event_filter(kind, query):
    clauses = []
    params = []
    if kind != "all":
        clauses.append("type=?")
        params.append(kind)
    if query:
        clauses.append("(instr(lower(username), lower(?))>0 OR instr(lower(action), lower(?))>0 OR instr(lower(detail), lower(?))>0)")
        params.extend([query] * 3)
    return (" WHERE " + " AND ".join(clauses) if clauses else ""), params
