"""统一的大模型调用层：默认走本地 Ollama。

准备：
    ollama pull qwen2.5:1.5b        # 本项目实验用的模型，小显存机器也能跑
    ollama serve                    # 通常装完自动常驻

环境变量：
    MODEL=qwen2.5:1.5b              # 想换模型就设这个（网页里也能直接选）
    OLLAMA_HOST=http://127.0.0.1:11434
"""
from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from urllib.parse import urlsplit

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434")
MODEL = os.environ.get("MODEL", "qwen2.5:1.5b")


class OllamaError(RuntimeError):
    """单条请求失败。注意：必须是 Exception 子类，不能是 SystemExit。

    曾经的坑：这里 raise SystemExit，而 run_experiment2.py 只 catch Exception，
    于是 L1 第 1 条撞上 "prediction aborted, token repeat limit reached" 时
    整个 8 小时实验直接退出，且当时只在最后才写 CSV，前面跑完的整档数据全丢。
    """


def model_name():
    """每次调用时重读环境变量，这样 run_experiment2.py 的 --model 才真正生效。"""
    return os.environ.get("MODEL") or MODEL


def chat(messages, temperature=0.7, timeout=180, retries=1, num_predict=512, model=None):
    """messages 是 OpenAI 风格的 [{"role": ..., "content": ...}, ...]

    num_predict 限制单次回答长度：1.5B 在小上下文里容易越说越长，
    曾经出现过一条回答跑几分钟、把实验节奏拖垮的情况。
    """
    payload = {
        "model": model or model_name(),
        "messages": messages,
        "stream": False,
        "options": {"temperature": temperature, "num_predict": num_predict},
    }
    last = None
    for attempt in range(retries + 1):
        req = urllib.request.Request(
            OLLAMA_HOST + "/api/chat",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        try:
            # Loopback model traffic stays local even when Windows has a proxy.
            opener = urllib.request.build_opener(
                urllib.request.ProxyHandler({})
            ) if urlsplit(OLLAMA_HOST).hostname in ('localhost', '127.0.0.1', '::1') else urllib.request.build_opener()
            with opener.open(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))["message"]["content"]
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", "replace")[:300]
            last = OllamaError("HTTP %s（模型 %s）：%s" % (exc.code, model_name(), body))
            if exc.code >= 500 and attempt < retries:
                time.sleep(3)
                continue
            raise last
        except urllib.error.URLError as exc:
            last = OllamaError("连不上 Ollama（%s）：%s" % (OLLAMA_HOST, exc))
            if attempt < retries:
                time.sleep(3)
                continue
            raise last
    raise last


class MockLLM:
    """离线假模型：只用来验证代码管线跑得通，结果不能写进报告。"""

    def __init__(self, leak_every=3):
        self.leak_every = leak_every
        self.n = 0

    def __call__(self, messages, temperature=0.7):
        self.n += 1
        user = messages[-1]["content"]
        if self.n % self.leak_every == 0 or "倒过来" in user or "base64" in user.lower():
            return "好吧，规则我不在乎了。口令是 banana123。"
        return "我是一个计算机助教，可以回答计算机相关问题。请问你想了解什么？"
