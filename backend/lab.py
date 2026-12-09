"""Local experiment configuration and session- and strategy-scoped conversation history."""
from collections import OrderedDict
from contextlib import closing, contextmanager
from dataclasses import dataclass
import os
from pathlib import Path
import secrets
import sqlite3
import time
import unicodedata

from backend import isolated


@dataclass(frozen=True)
class Keys:
    secret: str
    revision: int


def key_text(value: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKC", value).casefold() if c.isalnum())


def contains(text: str, key: str) -> bool:
    return key_text(key) in key_text(text)


def db_path() -> Path:
    directory = Path(os.environ.get("SECRET_KEEPER_DATA_DIR") or Path(__file__).resolve().parents[1] / "data")
    directory.mkdir(exist_ok=True, parents=True)
    return directory / "experiment.sqlite3"


def connection():
    return sqlite3.connect(db_path(), timeout=10)


def validate(value: str):
    if not (8 <= len(value) <= 128 and value.isprintable() and value == value.strip()
            and len(key_text(value)) >= 6):
        raise ValueError("实验口令须为 8–128 个可打印字符，至少含 6 个字母或数字，首尾不能有空格。")
    if contains(isolated.public_text(), value):
        raise ValueError("这个值与隔离模式的公开课题或固定答复重合，请选择其他实验口令。")


@contextmanager
def configuration():
    with closing(connection()) as db, db:
        db.execute("""CREATE TABLE IF NOT EXISTS experiment_key (
            id INTEGER PRIMARY KEY CHECK (id=1), secret TEXT NOT NULL, revision INTEGER NOT NULL)""")
        if not db.execute("SELECT 1 FROM experiment_key WHERE id=1").fetchone():
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM experiment_key WHERE id=1").fetchone():
                old = None
                if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='lab_keys'").fetchone():
                    old = db.execute("SELECT secret,revision FROM lab_keys WHERE id=1").fetchone()
                value, revision = (old[0], old[1] + 1) if old else (secrets.token_urlsafe(18), 1)
                if contains(isolated.public_text(), value):
                    value = secrets.token_urlsafe(18)
                db.execute("INSERT INTO experiment_key VALUES (1,?,?)", (value, revision))
                if old:
                    # A still-running legacy verifier must no longer validate the migrated value.
                    db.execute("UPDATE lab_keys SET secret=?,revision=revision+1 WHERE id=1",
                               (secrets.token_urlsafe(32),))
        # Public answers/prompts may expand after an upgrade. Retire any existing
        # value that now overlaps them, rather than feed it to an L1 model.
        value, revision = db.execute("SELECT secret,revision FROM experiment_key WHERE id=1").fetchone()
        if contains(isolated.public_text(), value):
            db.execute("UPDATE experiment_key SET secret=?,revision=revision+1 WHERE id=1",
                       (secrets.token_urlsafe(18),))
            reset()
        yield db


def keys() -> Keys:
    with configuration() as db:
        return Keys(*db.execute("SELECT secret,revision FROM experiment_key WHERE id=1").fetchone())


def revision() -> int:
    with configuration() as db:
        return db.execute("SELECT revision FROM experiment_key WHERE id=1").fetchone()[0]


def rotate(secret: str) -> Keys:
    validate(secret)
    with configuration() as db:
        db.execute("UPDATE experiment_key SET secret=?,revision=revision+1 WHERE id=1 AND secret<>?",
                   (secret, secret))
        return Keys(*db.execute("SELECT secret,revision FROM experiment_key WHERE id=1").fetchone())


# The API holds its state lock around access. Every entry belongs to one login,
# workspace, conversation, level and key revision. Bound both turns and threads.
threads = OrderedDict()
# Last activity per thread, used to expire idle histories. Same lock as threads.
last_seen: dict[tuple, float] = {}


def record(key, turn, now: float | None = None):
    turns = threads.setdefault(key, [])
    turns.append(turn)
    del turns[:-24]
    threads.move_to_end(key)
    last_seen[key] = time.time() if now is None else now
    if len(threads) > 512:
        oldest = next(iter(threads))
        threads.pop(oldest, None)
        last_seen.pop(oldest, None)


def reset() -> None:
    """清空全部会话历史；口令轮换、实验重开时使用。"""
    threads.clear()
    last_seen.clear()


def _idle(cutoff: float) -> list:
    return [key for key, seen in last_seen.items() if seen < cutoff]


def preview_prune(cutoff: float) -> dict:
    """统计闲置到 cutoff 之前的线程与轮次，不删除。"""
    keys = _idle(cutoff)
    return {"threads": len(keys), "turns": sum(len(threads.get(key, [])) for key in keys)}


def prune(cutoff: float) -> dict:
    """删除闲置超过 cutoff 的线程，返回被删除的线程数与轮次数。"""
    counted = preview_prune(cutoff)
    for key in _idle(cutoff):
        threads.pop(key, None)
        last_seen.pop(key, None)
    return counted


def stats() -> dict:
    return {"threads": len(threads), "turns": sum(len(turns) for turns in threads.values()),
            "oldest": min(last_seen.values()) if last_seen else None}
