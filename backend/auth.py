"""Minimal role-based login for the demo console.

Two roles:
- user  : can only chat; never sees strategy, checks, raw answers or experiment data.
- admin : full lab, experiment results, user monitoring and user-facing settings.

Accounts can be overridden with environment variables:
  SK_ADMIN_USER / SK_ADMIN_PASSWORD, SK_USER_USER / SK_USER_PASSWORD
Sessions live in memory, so restarting the server logs everyone out.
"""
from __future__ import annotations

import hmac
import os
import secrets
import threading
import time
from dataclasses import dataclass
from typing import Literal

from fastapi import Depends, Header, HTTPException

Role = Literal["user", "admin"]
SESSION_TTL = 12 * 3600


@dataclass(frozen=True)
class Account:
    username: str
    password: str
    role: Role
    display_name: str


def _accounts() -> dict[str, Account]:
    admin = Account(os.getenv("SK_ADMIN_USER", "admin"), os.getenv("SK_ADMIN_PASSWORD", "654321"),
                    "admin", "管理员")
    user = Account(os.getenv("SK_USER_USER", "user"), os.getenv("SK_USER_PASSWORD", "123456"),
                   "user", "体验用户")
    return {a.username: a for a in (admin, user)}


ACCOUNTS = _accounts()


@dataclass(frozen=True)
class Session:
    token: str
    username: str
    role: Role
    display_name: str
    expires: float

    def public(self):
        return {"username": self.username, "role": self.role, "display_name": self.display_name}


_sessions: dict[str, Session] = {}
_lock = threading.Lock()


def login(username: str, password: str, role: Role) -> Session:
    account = ACCOUNTS.get(username.strip())
    # Constant-time compare; same message for unknown user and wrong password.
    if account is None or not hmac.compare_digest(account.password.encode(), password.encode()):
        raise HTTPException(401, "账号或密码错误")
    if account.role != role:
        raise HTTPException(403, "该账号无权从此入口登录，请切换登录身份")
    session = Session(secrets.token_urlsafe(32), account.username, account.role,
                      account.display_name, time.time() + SESSION_TTL)
    with _lock:
        _expire_locked(time.time())
        _sessions[session.token] = session
    return session


def logout(token: str) -> None:
    with _lock:
        _sessions.pop(token, None)


def _expire_locked(now: float) -> int:
    """调用方已持有 _lock 时才用它，避免过期清理和登录互相等待。"""
    stale = [token for token, session in _sessions.items() if session.expires <= now]
    for token in stale:
        del _sessions[token]
    return len(stale)


def expire(now: float | None = None) -> int:
    """删除已经过期的登录令牌，返回删除数量。有效期内的令牌不会被清理。"""
    with _lock:
        return _expire_locked(time.time() if now is None else now)


def expired_count(now: float | None = None) -> int:
    with _lock:
        now = time.time() if now is None else now
        return sum(1 for session in _sessions.values() if session.expires <= now)


def stats() -> dict:
    """活跃 / 已过期令牌数量，供管理端展示可清理量。"""
    with _lock:
        now = time.time()
        live = [session for session in _sessions.values() if session.expires > now]
        return {"active": len(live), "expired": len(_sessions) - len(live),
                "admin": sum(1 for session in live if session.role == "admin"),
                "user": sum(1 for session in live if session.role == "user")}


def _token(authorization: str | None) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "请先登录")
    return authorization.removeprefix("Bearer ").strip()


def current_session(authorization: str | None = Header(default=None)) -> Session:
    token = _token(authorization)
    with _lock:
        session = _sessions.get(token)
        if session and session.expires < time.time():
            del _sessions[token]
            session = None
    if session is None:
        raise HTTPException(401, "登录已失效，请重新登录")
    return session


def require_admin(session: Session = Depends(current_session)) -> Session:
    if session.role != "admin":
        raise HTTPException(403, "仅管理员可访问")
    return session
