"""统一模型适配器接口。"""
from typing import Protocol

class ModelAdapter(Protocol):
    id: str
    name: str

    def models(self) -> list[str]: ...
    def chat(self, messages: list[dict], *, model: str, temperature: float) -> str: ...
