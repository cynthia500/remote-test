# Secret Keeper · Five Percent

计算机科学导论课程「守住口令」项目：React 前端、Python FastAPI 后端、本地 Ollama 模型调用，支持 L0–L6 攻防对比、普通用户聊天和管理员会话审计。

`main` 当前只维护最初 Secret Keeper 核心与 Ethan 最新前端整合后的可运行项目。
另一套守密助教实现保存在 [archive/ersshi66-spec](https://github.com/cynthia500/remote-test/tree/archive/ersshi66-spec)；调整前完整仓库保存在 [备份分支](https://github.com/cynthia500/remote-test/tree/backup/main-before-integration-20261202)。旧提交历史保留。

## 快速运行

需要 Python 3.10+、Ollama。仓库已带构建好的 React 页面，直接运行无需安装 Node.js。

在项目根目录打开 PowerShell，首次安装依赖：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
ollama pull qwen2.5:1.5b
```

打开 Ollama，然后双击 `Start.cmd`。浏览器自动打开 `http://127.0.0.1:8000`。
重复双击会直接打开已经运行的本项目。首次启动的服务窗口请保持打开，按 Ctrl+C 停止。

- 普通用户：`user` / `123456`。
- 管理员：`admin` / `654321`。
- 演示密码可通过 `SK_ADMIN_PASSWORD`、`SK_USER_PASSWORD` 等环境变量覆盖。
- 管理员可在页面选择已下载模型，并设置普通用户使用的防御策略。

端口被其他程序占用时：

```powershell
.\.venv\Scripts\python.exe run_console.py --port 8010
```

macOS/Linux 用户可创建并激活 `.venv`、安装相同依赖后运行 `python run_console.py`。

## 项目结构

```text
frontend/                  React + TypeScript 前端
  src/                     登录、普通聊天、管理员攻防台、日志与主题切换
  public/                  图片和交互资源
  dist/                    已构建页面，由 Python 后端提供
backend/                   Python FastAPI 后端
  main.py                  HTTP 接口、角色鉴权、用户配置、内存审计日志
  auth.py                  演示账号、登录令牌与会话校验
  services.py              核心控制器、七档策略注册表、实验数据读取
  security/defense.py       原始 Prompt、虚构口令、输入检测、输出检测、L4 校验
  llm/                     模型连接层
    base.py                模型适配器接口
    client.py              LLM HTTP 请求、超时及重试
    ollama.py              Ollama 模型列表和聊天适配器
    check.py               本地服务连通性检查
ollama/                    Ollama 服务与模型准备说明、检查和下载脚本
experiments/               批量实验及绘图脚本
  run_experiment.py        攻击样本与各级防御的批量评测
  make_charts.py           从历史 CSV 生成图表
datasets/                 攻击题库及 945 条原始历史实验记录
docs/                     使用说明、架构说明、原始资料、图表与截图
 tests/                    API、权限、口令保护和重复启动测试
Start.cmd                  Windows 一键启动
run_console.py             跨平台服务启动入口
requirements.txt           运行依赖
requirements-dev.txt       测试依赖
requirements-experiments.txt 绘图依赖
```

## 实际调用流程

```mermaid
flowchart TD
    U[用户 / 管理员] --> F[React 前端]
    F <-->|HTTP :8000| B[Python FastAPI 后端]
    B --> I[输入与文档安全检查]
    I --> C[策略控制器：Prompt / 历史 / 虚构口令]
    C --> L[backend/llm 模型连接层]
    L <-->|本地 API :11434| O[Ollama 服务]
    O <--> Q[本地 Qwen 模型]
    L --> S[输出检测与口令泄露处理]
    S --> B
    B --> A[用户请求的审计日志]
```

具体检查是否启用由所选 L0–L6 决定。L4 将实验口令留在程序中，通过猜测校验接口演示秘密隔离；L3/L6 增加输出守门。模型权重在本机 Ollama 缓存中，不上传仓库。

详细说明见 [项目架构](docs/项目架构.md) 和 [Ollama 准备](ollama/README.md)。

## 开发与验证

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -B -m unittest discover -s tests -v
.\.venv\Scripts\python.exe -m backend.llm.check
```

修改 React 后重新构建：在 `frontend/` 下执行 `pnpm install --frozen-lockfile`、`pnpm build`。
原前端源代码和已构建页面同时保留，未改页面时无需重复构建。

批量实验和绘图在根目录执行：

```powershell
.\.venv\Scripts\python.exe -m experiments.run_experiment --help
.\.venv\Scripts\python.exe -m pip install -r requirements-experiments.txt
.\.venv\Scripts\python.exe -m experiments.make_charts
```

## 数据与来源

- `datasets/results_v2_final.csv` 是原项目的历史实验，不是这次网页运行新采集的结果；模拟模型测试不能作为真实实验结果。
- 账号会话、用户端设置和最多 500 条审计日志保存在内存，重启服务后重置。浏览器普通用户聊天刷新后也会清空。
- 运行数据、虚拟环境、缓存、`.env` 和模型权重不纳入版本控制。
- 攻防核心来自最初 main 提交 `caefe60`，React 界面和配套 API 来自 Ethan 提交 `347bda5`，整合及启动修复见 [整合说明](docs/整合说明.md)。
