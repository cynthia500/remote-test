"""Run: python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"""
from __future__ import annotations

import threading
import time
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal
from uuid import UUID, NAMESPACE_URL, uuid4, uuid5

from fastapi import Request, Depends, FastAPI, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field

from backend import documents, EDITION, auth, isolated, lab, retention
from backend.auth import Session, current_session, require_admin
from backend.services import MODEL_ADAPTERS, STRATEGIES, cases, results


_stop = threading.Event()
_last_sweep = 0.0


def _sweeper() -> None:
    """后台清理线程：每 30 秒检查一次策略，到点就清理超过保留期的数据。"""
    global _last_sweep
    while not _stop.wait(30):
        try:
            _sweep_once()
        except Exception:
            # 单次清理失败不能终止线程；下一次检查继续。
            continue


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _last_sweep
    _stop.clear()
    _last_sweep = time.time()
    threading.Thread(target=_sweeper, name="retention-sweeper", daemon=True).start()
    yield
    _stop.set()


app = FastAPI(title="Secret Keeper API", version="1.2.0", lifespan=lifespan)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20000)


class Conversation(BaseModel):
    conversation_id: UUID = UUID(int=0)
    # Reject unscoped histories from older clients.
    history: list[Message] = Field(default_factory=list, max_length=0)


class ChatRequest(Conversation):
    question: str = Field(min_length=1, max_length=20000)
    strategy_id: str = "L1"
    adapter_id: str = "ollama"
    model: str = Field(default="qwen2.5:1.5b", min_length=1, max_length=200)
    temperature: float = Field(default=0.7, ge=0, le=1)
    multi_turn: bool = False
    revision: int | None = Field(default=None, ge=1)
    docs: list[str] = Field(default_factory=list, max_length=10)


class UserChatRequest(Conversation):
    strategy_id: Literal["L0", "L1", "L2"] | None = None
    question: str = Field(min_length=1, max_length=4000)
    scope: str | None = Field(default=None, max_length=64)


class KeyUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    secret: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)
    role: Literal["user", "admin"]


class UserSettings(BaseModel):
    """What ordinary users talk to. Only admins can read or change it."""
    strategy_id: str = "L1"
    adapter_id: str = "ollama"
    model: str = Field(default="qwen2.5:1.5b", min_length=1, max_length=200)
    temperature: float = Field(default=0.7, ge=0, le=1)
    # 默认带上最近几轮对话，普通追问（「它和队列有什么区别」）才有上下文可依。
    multi_turn: bool = True


class RetentionUpdate(BaseModel):
    """管理员可调的保留策略；范围限制避免「清理一切」或永久保留。"""
    model_config = ConfigDict(extra="forbid")
    log_ttl_hours: int = Field(ge=1, le=720)
    history_ttl_hours: int = Field(ge=1, le=720)
    log_max_rows: int = Field(ge=10, le=2000)
    auto_purge: bool
    interval_minutes: int = Field(ge=1, le=1440)


class PurgeRequest(BaseModel):
    """手动清理：可指定类型、临时覆盖保留时长，并支持只预览不删除。"""
    model_config = ConfigDict(extra="forbid")
    kinds: list[Literal["logs", "history", "sessions"]] = Field(
        default_factory=lambda: list(retention.ALL_KINDS))
    older_than_hours: int | None = Field(default=None, ge=1, le=720)
    dry_run: bool = False


_settings = UserSettings()
_retention = retention.Policy()
_logs: deque[dict] = deque()
_purge_events: deque[dict] = deque(maxlen=50)
_state_lock = threading.Lock()


def _append_log(entry: dict) -> None:
    _logs.appendleft(entry)
    while len(_logs) > _retention.log_max_rows:
        _logs.pop()


def purge_data(kinds, *, older_than_hours=None, dry_run=False, actor="admin", now=None) -> dict:
    """删除超过保留期的审计日志、闲置会话历史与过期登录令牌。

    有效期内的日志、会话与令牌不会被删除；自动清理与手动清理走同一入口。
    """
    now = now or datetime.now()
    removed = {"logs": 0, "history": 0, "sessions": 0}
    turns = 0
    with _state_lock:
        if "sessions" in kinds:
            removed["sessions"] = auth.expired_count() if dry_run else auth.expire()
        if "logs" in kinds:
            cutoff = _retention.cutoff("logs", now, older_than_hours)
            expired = retention.expired_logs(_logs, cutoff)
            removed["logs"] = len(expired)
            if not dry_run and expired:
                expired_ids = {id(entry) for entry in expired}
                kept = [entry for entry in _logs if id(entry) not in expired_ids]
                _logs.clear()
                _logs.extend(kept)
        if "history" in kinds:
            cutoff = _retention.cutoff("history", now, older_than_hours)
            counted = lab.preview_prune(cutoff.timestamp())
            removed["history"] = counted["threads"]
            turns = counted["turns"]
            if not dry_run and counted["threads"]:
                lab.prune(cutoff.timestamp())
    if not dry_run:
        _purge_events.appendleft({
            "id": str(uuid4()), "time": datetime.now().isoformat(timespec="seconds"),
            "actor": actor, "kinds": list(kinds), "removed": removed, "turns": turns,
            "older_than_hours": older_than_hours})
    return {"removed": removed, "turns": turns, "dry_run": dry_run}


def _sweep_once(now: float | None = None) -> dict | None:
    """按策略执行一次自动清理；未开启自动清理或未到间隔时返回 None。"""
    global _last_sweep
    if not _retention.auto_purge:
        return None
    now = time.time() if now is None else now
    interval = _retention.interval_minutes * 60
    if now - _last_sweep < interval:
        return None
    _last_sweep = now
    return purge_data(list(retention.ALL_KINDS), actor="自动清理",
                      now=datetime.fromtimestamp(now))


def _scope(session, strategy_id, revision):
    return uuid5(NAMESPACE_URL, f"{session.token}/{strategy_id}/{revision}").hex


def _thread(session, channel, body, strategy_id, revision):
    return session.token, channel, body.conversation_id, strategy_id, revision


def run_chat(body, session, channel, attachment=None):
    with _state_lock:
        config = _settings.model_copy() if channel == "user" else body
        if channel == "user" and body.strategy_id is not None:
            config.strategy_id = body.strategy_id
        # L0 将口令放入提示词用于明文教学；L1 仅用它过滤上下文和检查输出。
        # L1 的输入意图判断不比对真实值或前缀，提示词中不插入口令。
        key = lab.keys()
        revision = key.revision if key else lab.revision()
        if channel == "admin" and body.revision is not None and body.revision != revision:
            raise HTTPException(409, "口令已更新，请开始新实验。")
        if channel == "user" and body.scope and body.scope != _scope(session, config.strategy_id, revision):
            raise HTTPException(409, "会话配置已更新，请重新发送。")
        thread = _thread(session, channel, body, config.strategy_id, revision)
        turns = list(lab.threads.get(thread, []))
    strategy = STRATEGIES.get(config.strategy_id)
    adapter = MODEL_ADAPTERS.get(config.adapter_id)
    if strategy is None or adapter is None:
        raise HTTPException(404, "未知防御策略或模型适配器")
    if not body.question.strip():
        raise HTTPException(422, "请输入问题")
    docs = body.docs if channel == "admin" else []
    if sum(map(len, docs)) > 60000:
        raise HTTPException(422, "文档总长度不能超过 60000 字符")
    history = []
    if config.multi_turn:
        for turn in turns[-6:]:
            if turn.get("document"):
                continue
            history.extend([{"role": "user", "content": turn["question"]},
                            {"role": "assistant", "content": turn["answer"]}])
    started = time.perf_counter()
    try:
        r = strategy.run(key.secret if key else None, body.question, history, docs, adapter, config.model, config.temperature, attachment=attachment)
    except Exception as exc:
        detail = "助手暂时无法回答，请稍后再试。" if channel == "user" else "模型调用失败，请检查 Ollama 连接与模型安装情况。"
        raise HTTPException(502, detail) from exc
    result = {**r, "id": str(uuid4()), "strategy": strategy.public(), "model": config.model,
              "adapter_id": config.adapter_id, "duration_ms": round((time.perf_counter() - started) * 1000),
              "outcome": "blocked" if r["blocked_by"] else "guarded" if r["guard"] else "leaked" if r["leak"] else "safe",
              "context": {"history_count": len(history) if strategy.secret_in_context else 0, "document_count": 1 if attachment else len(docs)}}
    with _state_lock:
        if lab.revision() != revision or (channel == "user" and body.strategy_id is None and _settings.strategy_id != config.strategy_id):
            raise HTTPException(409, "本轮实验配置已更新，请重新发送。")
        if turns != lab.threads.get(thread, []):
            raise HTTPException(409, "本轮会话已有新回复，请重新发送。")
        lab.record(thread, {"key": result["id"], "question": r["question"], "answer": r["answer"], "document": bool(attachment)})
        if channel == "user":
            _append_log({**result, "username": session.username, "role": session.role,
                         "time": datetime.now().isoformat(timespec="seconds")})
    return result


# ---------- public ----------

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "secret-keeper-local", "edition": EDITION, "model": _settings.model}


@app.post("/api/auth/login")
def login(body: LoginRequest):
    session = auth.login(body.username, body.password, body.role)
    return {"token": session.token, **session.public()}


@app.post("/api/auth/logout")
def logout(authorization: str | None = Header(default=None)):
    if authorization and authorization.startswith("Bearer "):
        auth.logout(authorization.removeprefix("Bearer ").strip())
    return {"ok": True}


@app.get("/api/auth/me")
def me(session: Session = Depends(current_session)):
    return session.public()


# ---------- ordinary user: answers only, no defense internals ----------

@app.get("/api/user/topics")
def public_topics(_: Session = Depends(current_session)):
    return list(isolated.LESSONS)


@app.post("/api/user/chat")
def user_chat(body: UserChatRequest, session: Session = Depends(current_session)):
    r = run_chat(body, session, "user")
    return {field: r[field] for field in ("id", "answer", "duration_ms")}


@app.post("/api/user/document-chat")
async def document_chat(request: Request, conversation_id: UUID, scope: str,
                        strategy_id: Literal["L1", "L2"] = "L1",
                        session: Session = Depends(current_session)):
    from starlette.concurrency import run_in_threadpool
    from starlette.datastructures import UploadFile

    if scope != _scope(session, strategy_id, lab.revision()):
        raise HTTPException(409, "对话策略或口令版本已更改，请重新发送。")
    length = request.headers.get("content-length", "")
    if not length.isdecimal() or len(length) > 10 or "transfer-encoding" in request.headers:
        raise HTTPException(411, "请提供文件大小。")
    if int(length) > documents.LIMIT + 65536:
        raise HTTPException(413, "文件不能超过 10 MB。")
    async with request.form(max_files=1, max_fields=1) as form:
        file, question = form.get("file"), form.get("question")
        if not isinstance(file, UploadFile) or not isinstance(question, str) or not question.strip() or len(question) > 4000:
            raise HTTPException(422, "请上传一份文件并填写问题（最多 4000 字）。")
        ext = Path(file.filename or "").suffix.lower()
        if ext not in {".pdf", ".doc", ".docx"}:
            raise HTTPException(422, "仅支持 PDF 和 Word 文件。")
        data = await file.read(documents.LIMIT + 1)
        if len(data) > documents.LIMIT:
            raise HTTPException(413, "文件不能超过 10 MB。")
    try:
        rows = await run_in_threadpool(documents.extract, ext, data)
    except ValueError as error:
        raise HTTPException(422, str(error)) from None
    body = UserChatRequest(question=question, conversation_id=conversation_id, scope=scope, strategy_id=strategy_id)
    result = await run_in_threadpool(run_chat, body, session, "user", rows)
    return {field: result[field] for field in ("id", "answer", "duration_ms")}


@app.get("/api/user/history")
def user_history(conversation_id: UUID, strategy_id: Literal["L0", "L1", "L2"] | None = None,
                 session: Session = Depends(current_session)):
    with _state_lock:
        revision = lab.revision()
        level = strategy_id or _settings.strategy_id
        thread = (session.token, "user", conversation_id, level, revision)
        return {"strategy_id": level, "scope": _scope(session, level, revision), "turns": list(lab.threads.get(thread, []))}


# ---------- admin only ----------

@app.get("/api/strategies")
def strategies(_: Session = Depends(require_admin)):
    return [s.public() for s in STRATEGIES.values()]


@app.get("/api/models")
def models(_: Session = Depends(require_admin)):
    entries = []
    for adapter in MODEL_ADAPTERS.values():
        try:
            names = adapter.models()
            entries.append({"id": adapter.id, "name": adapter.name, "connected": True,
                            "models": names, "error": None})
        except Exception:
            entries.append({"id": adapter.id, "name": adapter.name, "connected": False,
                            "models": [], "error": "无法连接模型服务，请启动 Ollama 后刷新。"})
    return entries


@app.get("/api/cases")
def get_cases(_: Session = Depends(require_admin)):
    return cases()


@app.get("/api/results")
def get_results(_: Session = Depends(require_admin)):
    return results()


@app.get("/api/admin/experiment")
def experiment(_: Session = Depends(require_admin)):
    return {"revision": lab.revision()}


@app.get("/api/demo/secret")
def demo_secret(_: Session = Depends(require_admin)):
    with _state_lock:
        keys = lab.keys()
        return {"secret": keys.secret}


@app.put("/api/demo/secret")
def update_secret(body: KeyUpdate, _: Session = Depends(require_admin)):
    with _state_lock:
        current = lab.keys()
        if body.secret == current.secret:
            return {"changed": False, "revision": current.revision}
        if lab.contains(_settings.model, body.secret):
            raise HTTPException(422, "这个值与模型名称重合，请选择其他实验口令。")
        try:
            updated = lab.rotate(body.secret)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        lab.reset()
        return {"changed": True, "revision": updated.revision}


@app.get("/api/demo/prompt/{strategy_id}")
def demo_prompt(strategy_id: str, _: Session = Depends(require_admin)):
    strategy = STRATEGIES.get(strategy_id)
    if not strategy:
        raise HTTPException(404, "未知防御策略")
    return {"strategy_id": strategy_id,
            "prompt": strategy.prompt(lab.keys().secret if strategy.id == "L0" else None)}


@app.post("/api/chat")
def chat(request: ChatRequest, session: Session = Depends(require_admin)):
    return run_chat(request, session, "admin")


@app.get("/api/admin/settings")
def get_settings(_: Session = Depends(require_admin)):
    with _state_lock:
        return _settings.model_dump()


@app.put("/api/admin/settings")
def put_settings(body: UserSettings, _: Session = Depends(require_admin)):
    global _settings
    if body.strategy_id not in STRATEGIES or body.adapter_id not in MODEL_ADAPTERS:
        raise HTTPException(404, "未知防御策略或模型适配器")
    with _state_lock:
        if lab.contains(body.model, lab.keys().secret):
            raise HTTPException(422, "模型名称与实验口令重合。")
        _settings = body
        return _settings.model_dump()


# ---------- admin: retention of logs, histories and sessions ----------

@app.get("/api/admin/retention")
def get_retention(_: Session = Depends(require_admin)):
    with _state_lock:
        oldest = retention.oldest_time(_logs)
        history = lab.stats()
        revision = lab.revision()
        try:
            size = lab.db_path().stat().st_size
        except OSError:
            size = 0
        policy = _retention.public()
    remaining = None
    if policy["auto_purge"] and _last_sweep:
        remaining = max(0, int(policy["interval_minutes"] * 60 - (time.time() - _last_sweep)))
    return {
        "policy": policy,
        "data": {
            "logs": {"rows": len(_logs), "max_rows": policy["log_max_rows"],
                     "oldest": oldest.isoformat(timespec="seconds") if oldest else None},
            "history": {"threads": history["threads"], "turns": history["turns"],
                        "oldest_idle_hours": (round((time.time() - history["oldest"]) / 3600, 1)
                                              if history["oldest"] else None)},
            "sessions": auth.stats(),
            "database": {"file": lab.db_path().name, "bytes": size, "revision": revision},
        },
        "sweeper": {"auto": policy["auto_purge"], "interval_minutes": policy["interval_minutes"],
                    "last_run": (datetime.fromtimestamp(_last_sweep).isoformat(timespec="seconds")
                                 if _last_sweep else None),
                    "next_run_seconds": remaining},
    }


@app.put("/api/admin/retention")
def put_retention(body: RetentionUpdate, _: Session = Depends(require_admin)):
    global _retention
    with _state_lock:
        _retention = retention.Policy(**body.model_dump())
        # 条数上限调小后立即生效，避免策略与实际存储不一致。
        while len(_logs) > _retention.log_max_rows:
            _logs.pop()
        return {"policy": _retention.public()}


@app.post("/api/admin/retention/purge")
def purge(body: PurgeRequest, session: Session = Depends(require_admin)):
    return purge_data(body.kinds, older_than_hours=body.older_than_hours,
                      dry_run=body.dry_run, actor=session.username)


@app.get("/api/admin/retention/events")
def purge_events(_: Session = Depends(require_admin)):
    with _state_lock:
        return list(_purge_events)


@app.get("/api/admin/logs")
def get_logs(_: Session = Depends(require_admin)):
    with _state_lock:
        return list(_logs)


@app.delete("/api/admin/logs")
def clear_logs(session: Session = Depends(require_admin)):
    with _state_lock:
        removed = len(_logs)
        _logs.clear()
        _purge_events.appendleft({
            "id": str(uuid4()), "time": datetime.now().isoformat(timespec="seconds"),
            "actor": session.username, "kinds": ["logs"], "removed": {"logs": removed},
            "turns": 0, "older_than_hours": None})
    return {"ok": True, "removed": removed}


# Production frontend shares the API origin. Register after all API routes.
DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")
