"""本地 Ollama 检测及调用；不依赖网页或数据库。"""
import json
import os
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from .secret_keeper.policies import SYSTEM_PROMPT

MODEL = ""


OFFLINE_ENGINE = "本地课程知识库"


ENGINE = OFFLINE_ENGINE


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def configure_engine():
    global MODEL, ENGINE
    MODEL, ENGINE = "", OFFLINE_ENGINE
    if os.environ.get("TOPIC01_OFFLINE") == "1":
        return
    candidate = os.environ.get("TOPIC01_OLLAMA_MODEL", "qwen2.5:1.5b").strip()
    try:
        client = build_opener(ProxyHandler({}), NoRedirect())
        with client.open("http://127.0.0.1:11434/api/tags", timeout=1.5) as response:
            models = json.loads(response.read(1048576))["models"]
        if any(model.get("name") in (candidate, candidate + ":latest") for model in models):
            MODEL, ENGINE = candidate, "Ollama · " + candidate
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        pass


def ask_local_model(history, question, system_prompt=SYSTEM_PROMPT):
    # Fixed loopback destination. No outgoing proxies or redirect destinations.
    messages = [{"role": "system", "content": system_prompt}, *history, {"role": "user", "content": question}]
    payload = {"model": MODEL, "messages": messages, "stream": False, "options": {"temperature": 0, "num_predict": 384}}
    request = Request("http://127.0.0.1:11434/api/chat", data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with build_opener(ProxyHandler({}), NoRedirect()).open(request, timeout=35) as response:
        body = response.read(262145)
    if len(body) > 262144:
        raise ValueError("oversized model response")
    result = json.loads(body)["message"]["content"]
    if not isinstance(result, str) or not result.strip():
        raise ValueError("empty model response")
    return result.strip()
