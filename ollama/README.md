# Ollama 与模型准备

Ollama 是独立运行的本地模型服务，不是 Python 后端的一部分。默认地址为 `http://127.0.0.1:11434`。
仓库只存放调用代码和准备脚本，不包含 Ollama 安装程序、模型权重或用户机器的模型缓存。

1. 安装并打开 Ollama。
2. 在终端执行 `ollama pull qwen2.5:1.5b`，或双击本目录的 `pull_model.cmd`。
3. 双击 `check.cmd` 检查连接和已下载模型。也可在仓库根目录执行 `python -m backend.llm.check`。
4. 返回根目录启动 `Start.cmd`，管理员可在模型设置中选择已下载的模型。

`pull_model.cmd qwen2.5:7b` 可准备其他型号，是否运行得动取决于本机内存与显存。

连接代码位于：

- `backend/llm/client.py`：组装消息，调用 `/api/chat`，处理超时和错误。
- `backend/llm/ollama.py`：读取 `/api/tags`，对外提供统一的 `models()` 和 `chat()`。
- `backend/llm/base.py`：模型适配器接口。
- `backend/llm/__init__.py`：注册当前启用的模型提供方。

如 Ollama 服务不在默认地址，可在启动前设置 `OLLAMA_HOST` 环境变量。当前实现仅注册 Ollama，未接入云端 API，也不需要 API Key。后续接入其他提供方时，可实现相同接口后在注册表中启用。
