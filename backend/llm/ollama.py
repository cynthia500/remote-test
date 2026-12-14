"""Ollama 模型列表与对话适配器，服务默认位于本机 11434 端口。"""
import json
import urllib.request
from urllib.parse import urlsplit
from . import client as llm

class OllamaAdapter:
    id = "ollama"
    name = "Ollama · 本地推理"

    def models(self):
        opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({})
        ) if urlsplit(llm.OLLAMA_HOST).hostname in ('localhost', '127.0.0.1', '::1') else urllib.request.build_opener()
        with opener.open(llm.OLLAMA_HOST + "/api/tags", timeout=3) as response:
            data = json.load(response)
        return [m["name"] for m in data.get("models", []) if m.get("name")]

    def chat(self, messages, *, model, temperature):
        # Explicit model per call: concurrent browser sessions cannot overwrite each other.
        return llm.chat(messages, model=model, temperature=temperature)

    def select_evidence(self, messages, *, model, temperature):
        return llm.chat(messages, model=model, temperature=0, num_predict=60, timeout=25, retries=0)

    def choose_public_answer(self, messages, *, model, temperature):
        # Only A/B is consumed; do not generate a full chat answer.
        return llm.chat(messages, model=model, temperature=temperature, num_predict=2)
