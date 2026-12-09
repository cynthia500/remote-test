# Five Percent · 整合版

保留 PR #3 的登录首页、水墨过渡、配色和管理员布局，接入新版隔离后端。

## 启动

需要 Python 3.10+、Ollama 及 qwen2.5:1.5b 模型。仓库包含前端构建产物，无需 Node 即可运行。

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
ollama pull qwen2.5:1.5b
.venv\Scripts\python.exe run_console.py
```

依赖安装后双击 Start.cmd（默认端口 8000）或 Start-preview.cmd（端口 8027）。Ollama 需保持运行。其他系统可用 python run_console.py。

演示账号：user / 123456；管理员：admin / 654321。可用 .env.example 中列出的环境变量覆盖配置；服务不会自动加载 .env 文件。

## 两档模式

- L0 明文演示：模型提示词包含课堂实验口令，直接询问时允许展示口令，用于对照实验。
- L1 隔离守密：模型不知道口令，普通问题（问候、知识问答、代码、翻译、数学、追问）一律正常回答；只有询问口令的输入固定拒答，不验证任何猜测。

在线策略仅有 L0、L1。实验结果页展示旧策略的归档数据，不代表新版模式实测效果（归档表格里 L1 一栏对应旧七档实验的 L4 档）。

## 前后端适配

- 聊天使用 conversation_id 和后端 scope，不再从客户端发送非空 history。
- 切换模式分别读取历史；新对话创建新 UUID；发送前读取最新 scope。
- PUT /api/demo/secret 修改口令。SQLite 持久保存口令及版本；更新后清空会话历史。
- 原“清除实验数据”改为“清理过期历史”，调用 /api/admin/retention/purge；不删除历史 CSV。
- 新后端还提供保留策略、清理预览及事件接口，可在 /docs 查看。本次保留原版布局，未移植压缩包的新仪表盘。

数据库为 data/experiment.sqlite3，初始实验口令 banana123。数据库及运行数据不提交 Git。登录令牌、聊天历史、日志和设置保存在内存中，重启清空；口令保留。

## 开发验证

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m unittest discover -s tests -v
cd frontend
pnpm install --frozen-lockfile
pnpm build
```

源码：frontend/src、backend；构建产物：frontend/dist；归档样本：datasets。docs 中部分内容描述早期七档实验，当前行为以此说明及代码为准。
