"""数据保留策略与过期筛选。

管理员在 /api/admin/retention 设置审计日志与会话历史的保留时长，后台清理
线程按策略删除超期数据，手动清理支持 dry_run 预览。

本模块只负责策略和「哪些条目已过期」的判断，真正的删除由 backend.main
在状态锁内完成，保证内存结构始终只有一个写入口。
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from datetime import datetime, timedelta
from typing import Iterable, Literal

Kind = Literal["logs", "history", "sessions"]
ALL_KINDS: tuple[Kind, ...] = ("logs", "history", "sessions")


@dataclass
class Policy:
    """管理员可调的保留策略，默认值对应短周期的课堂演示。"""

    log_ttl_hours: int = 72       # 审计日志保留 3 天
    history_ttl_hours: int = 24   # 闲置会话历史保留 1 天
    log_max_rows: int = 500       # 审计日志条数硬上限，超出即丢弃最旧的
    auto_purge: bool = True       # 是否开启后台自动清理
    interval_minutes: int = 10    # 自动清理检查间隔

    def public(self) -> dict:
        return asdict(self)

    def cutoff(self, kind: Kind, now: datetime, hours: int | None = None) -> datetime:
        """计算某个类型的过期分界时间；hours 用于单次清理临时覆盖策略。"""
        if hours is None:
            hours = self.log_ttl_hours if kind == "logs" else self.history_ttl_hours
        return now - timedelta(hours=hours)


def parse_time(text: str | None) -> datetime | None:
    """解析日志里的 ISO 时间；无法解析的条目视为「时间未知」，不会被清理。"""
    if not text:
        return None
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        return None


def expired_logs(entries: Iterable[dict], cutoff: datetime) -> list[dict]:
    """返回时间早于 cutoff 的日志条目。"""
    out = []
    for entry in entries:
        when = parse_time(entry.get("time"))
        if when is not None and when < cutoff:
            out.append(entry)
    return out


def oldest_time(entries: Iterable[dict]) -> datetime | None:
    times = [t for t in (parse_time(e.get("time")) for e in entries) if t is not None]
    return min(times) if times else None
