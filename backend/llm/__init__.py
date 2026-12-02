"""模型适配器注册表；仅启用本地 Ollama。"""
from .base import ModelAdapter
from .ollama import OllamaAdapter

MODEL_ADAPTERS: dict[str, ModelAdapter] = {"ollama": OllamaAdapter()}
