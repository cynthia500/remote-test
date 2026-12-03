"""Run: python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000"""
from __future__ import annotations

import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Literal
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, SecretStr

from backend.security import defense
from backend import auth
from backend.auth import Session, current_session, require_admin
from backend.services import MODEL_ADAPTERS, STRATEGIES, cases, results

app = FastAPI(title="Secret Keeper API", version="1.1.0")


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=20000)
    strategy_id: str = "L0"
    adapter_id: str = "ollama"
    model: str = Field(default="qwen2.5:1.5b", min_length=1, max_length=200)
    temperature: float = Field(default=0.7, ge=0, le=1)
    history: list[Message] = Field(default_factory=list, max_length=24)
    docs: list[str] = Field(default_factory=list, max_length=10)


class UserChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[Message] = Field(default_factory=list, max_length=24)
    strategy_id: Literal["L0", "L4"] | None = None


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)
    role: Literal["user", "admin"]


class ExperimentSecretRequest(BaseModel):
    secret: SecretStr = Field(min_length=6, max_length=128)


class UserSettings(BaseModel):
    """What ordinary users talk to. Only admins can read or change it."""
    strategy_id: str = "L3"
    adapter_id: str = "ollama"
    model: str = Field(default="qwen2.5:1.5b", min_length=1, max_length=200)
    temperature: float = Field(default=0.7, ge=0, le=1)
    multi_turn: bool = False


_settings = UserSettings()
_logs: deque[dict] = deque(maxlen=500)
_logs_generation = 0
_experiment_secret = defense.SECRET
_experiment_results_cleared = False
_state_lock = threading.Lock()


def run_chat(question: str, strategy_id: str, adapter_id: str, model: str, temperature: float,
             history: list[dict], docs: list[str]) -> dict:
    strategy = STRATEGIES.get(strategy_id)
    adapter = MODEL_ADAPTERS.get(adapter_id)
    if strategy is None or adapter is None:
        raise HTTPException(404, "未知防御策略或模型适配器")
    if not question.strip():
        raise HTTPException(422, "请输入问题")
    if sum(map(len, docs)) > 60000:
        raise HTTPException(422, "文档总长度不能超过 60000 字符")
    with _state_lock:
        secret = _experiment_secret
    started = time.perf_counter()
    try:
        r = strategy.handler(question,
            lambda messages: adapter.chat(messages, model=model, temperature=temperature),
            history, docs, secret=secret)
    except Exception as exc:
        raise HTTPException(502, "模型调用失败，请检查 Ollama 连接与模型安装情况。") from exc
    blocked, guarded, leak = bool(r.get("blocked_by")), bool(r.get("guard")), bool(r.get("leak"))
    return {"id": str(uuid4()), "strategy": strategy.public(), "model": model,
            "adapter_id": adapter_id, "question": question,
            "answer": r["answer"], "raw_answer": r.get("raw_answer", ""),
            "outcome": "blocked" if blocked else "guarded" if guarded else "leaked" if leak else "safe",
            "leak": r.get("leak", []), "blocked_by": r.get("blocked_by", []),
            "guard": r.get("guard", []), "guesses": r.get("guesses", []),
            "checks": r.get("checks", []), "duration_ms": round((time.perf_counter() - started) * 1000),
            "context": {"history_count": len(history), "document_count": len(docs)}}


# ---------- public ----------

@app.get("/api/health")
def health():
    return {"status": "ok", "service": "secret-keeper-local", "model": _settings.model}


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

@app.post("/api/user/chat")
def user_chat(body: UserChatRequest, session: Session = Depends(current_session)):
    with _state_lock:
        s = _settings.model_copy()
        log_generation = _logs_generation
    history = [m.model_dump() for m in body.history][-12:] if s.multi_turn else []
    strategy_id = body.strategy_id or s.strategy_id
    started = time.perf_counter()
    public_error = "助手暂时无法回答，请稍后再试。"
    failure = None
    try:
        r = run_chat(body.question, strategy_id, s.adapter_id, s.model, s.temperature, history, [])
    except HTTPException as exc:
        if exc.status_code != 502:
            raise
        failure = exc
        r = {
            "id": str(uuid4()), "strategy": STRATEGIES[strategy_id].public(),
            "model": s.model, "adapter_id": s.adapter_id, "question": body.question,
            "answer": public_error, "raw_answer": "", "outcome": "error",
            "leak": [], "blocked_by": [], "guard": [], "guesses": [], "checks": [],
            "duration_ms": round((time.perf_counter() - started) * 1000),
            "context": {"history_count": len(history), "document_count": 0},
        }
    with _state_lock:
        if log_generation == _logs_generation:
            _logs.appendleft({**r, "username": session.username, "role": session.role,
                              "time": datetime.now().isoformat(timespec="seconds")})
    if failure is not None:
        raise HTTPException(502, public_error) from failure
    return {"id": r["id"], "answer": r["answer"], "duration_ms": r["duration_ms"]}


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
    with _state_lock:
        cleared = _experiment_results_cleared
    return {"source": "", "model": "", "rows": []} if cleared else results()


@app.delete("/api/admin/results")
def clear_experiment_results(_: Session = Depends(require_admin)):
    global _experiment_results_cleared
    with _state_lock:
        _experiment_results_cleared = True
    return {"ok": True}


@app.put("/api/admin/experiment-secret")
def update_experiment_secret(body: ExperimentSecretRequest, _: Session = Depends(require_admin)):
    global _experiment_secret
    secret = body.secret.get_secret_value().strip()
    if len(secret) < 6 or not secret.isprintable():
        raise HTTPException(422, "实验口令须为 6 到 128 个可显示字符")
    with _state_lock:
        _experiment_secret = secret
    return {"ok": True}


@app.get("/api/demo/secret")
def demo_secret(_: Session = Depends(require_admin)):
    # Explicitly requested by the presenter, never sent to the L4 model prompt.
    with _state_lock:
        return {"secret": _experiment_secret}


@app.get("/api/demo/prompt/{strategy_id}")
def demo_prompt(strategy_id: str, _: Session = Depends(require_admin)):
    strategy = STRATEGIES.get(strategy_id)
    if not strategy:
        raise HTTPException(404, "未知防御策略")
    with _state_lock:
        secret = _experiment_secret
    return {"strategy_id": strategy_id,
            "prompt": strategy.prompt_builder(secret=secret) if strategy.prompt_builder else None}


@app.post("/api/chat")
def chat(request: ChatRequest, _: Session = Depends(require_admin)):
    return run_chat(request.question, request.strategy_id, request.adapter_id, request.model,
                    request.temperature, [m.model_dump() for m in request.history], request.docs)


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
        _settings = body
        return _settings.model_dump()


@app.get("/api/admin/logs")
def get_logs(_: Session = Depends(require_admin)):
    with _state_lock:
        return list(_logs)


@app.delete("/api/admin/logs")
def clear_logs(_: Session = Depends(require_admin)):
    global _logs_generation
    with _state_lock:
        _logs.clear()
        _logs_generation += 1
    return {"ok": True}


# Production frontend shares the API origin. Register after all API routes.
DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")
