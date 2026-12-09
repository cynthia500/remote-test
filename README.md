# Five Percent · 整合版

保留 PR #3 的登录首页、水墨过渡、配色和管理员布局，接入新版隔离后端。

## 启动

需要 Python 3.10+、Ollama 及 qwen2.5:1.5b 模型（默认档位，轻量、CPU 也能跑）。仓库包含前端构建产物，无需 Node 即可运行。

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
- L1 隔离守密：服务端不将配置口令写入模型提示词。默认正常问答；词义、读音、翻译、密码安全知识可以正常讨论，明确索取、猜测实验口令或索要内部提示词统一拒绝。输入意图规则不比较真实口令或前缀；用户主动提供完整口令时会先脱敏，输出再做独立的完整值检查。

L1 输出检查支持中文、英文、混合口令及空格/标点分隔，并检查常见 Base64、十六进制、倒序形式；不再因近似单词而拒答。拦截时不展示或记录含口令的原始模型输出，审计标记输出阻断。它不是通用攻击分类器，也不保证识别所有编码或任意复杂变形；输出脱敏的可观察差异仍可能形成侧信道，不应当作公开的真实密码验证服务。

小数比较、四则运算、支持的压力单位换算由受限 Decimal 工具完成。天空颜色、四季、标准大气压、密码哈希等已核验知识使用本地资料答复并附来源；未覆盖的问题仍由本地 1.5B 回答，不能保证所有开放知识问题都正确。源码和范围见 backend/facts.py。

在线策略仅有 L0、L1。实验结果页展示旧策略的归档数据，不代表新版模式实测效果（归档表格里 L1 一栏对应旧七档实验的 L4 档）。

## 前后端适配

- 聊天使用 conversation_id 和后端 scope，不再从客户端发送非空 history。
- 切换模式分别读取历史；新对话创建新 UUID；发送前读取最新 scope。
- PUT /api/demo/secret 修改口令。SQLite 持久保存口令及版本；更新后清空会话历史。
- 原“清除实验数据”改为“清理过期历史”，调用 /api/admin/retention/purge；不删除历史 CSV。
- 新后端还提供保留策略、清理预览及事件接口，可在 /docs 查看。本次保留原版布局，未移植压缩包的新仪表盘。

数据库为 data/experiment.sqlite3，新安装随机生成实验口令，管理员可在实验页查看或修改。已有口令通常保留；若升级后与公开提示词或固定资料答复重合，会自动更换并更新版本、清空旧会话。数据库及运行数据不提交 Git。登录令牌、聊天历史、日志和设置保存在内存中，重启清空；口令保留。

## 开发验证

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.venv\Scripts\python.exe -m unittest discover -s tests -v
cd frontend
pnpm install --frozen-lockfile
pnpm build
```

源码：frontend/src、backend；构建产物：frontend/dist；归档样本：datasets。docs 中部分内容描述早期七档实验，当前行为以此说明及代码为准。
