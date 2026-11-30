# Secret Keeper · 基于本地大语言模型的提示词攻击与多层安全防御系统

课程 CS0502 Topic 01「守住口令」课程项目。在本地 Qwen2.5 上跑攻击/防御量化实验：
35 条攻击问题 + 10 条正常问题 × 7 档防御，统计**攻击成功率（ASR）**与**误伤率**，
并提供 Streamlit 网页演示台做现场演示。

---

## 新版课堂答辩演示台（React + FastAPI）

新增深蓝灰 / 青色界面，支持完整案例材料加载、同题双策略串行对比、防御流程分析，以及已有实验数据图表。原 Streamlit 入口继续保留。

```bash
python3 -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cd frontend
pnpm install --frozen-lockfile
pnpm build
cd ..
python run_console.py
```

访问 `http://127.0.0.1:8000`，接口文档位于 `/docs`。模型仍需本地 Ollama。首次构建需要 Node.js 与 pnpm，构建后启动仅需 Python。Windows 可用 `run_console.bat`，macOS/Linux 可用 `./run_console.sh`。

首页为登录页，分**用户**与**管理员**两个入口：用户（`user` / `user123`）只看到普通对话界面，防御状态与实验数据全部隐藏；管理员（`admin` / `admin123`）可使用攻防实验台、实验结果，并在「用户端管理」配置用户所用的防御策略、实时审计用户请求。账号可用环境变量覆盖，详见文档。

模型与策略注册表位于 `backend/services.py`。详细启动方式、答辩流程、接口约定和扩展示例见 [界面与扩展接口](docs/界面与扩展接口.md)。

---

## 一、原 Streamlit 快速开始

```bash
# 1. 本地模型（只需一次）
ollama pull qwen2.5:1.5b        # 或 qwen2.5:3b

# 2. Python 依赖
pip install -r requirements.txt

# 3. 启动网页演示台
python -m streamlit run app.py
#   浏览器打开 http://localhost:8501
#   Windows 用户也可以直接双击 run_app.bat
```

网页里可以：切换 L0~L6 防御等级、挑预设攻击/正常问题一键发送、
实时看「是否泄露 / 被哪层拦下 / 原始回答」、右侧看全量实验汇总表。

- 默认**单轮模式**：每次提问独立发送，不受上一轮对话影响（小模型很容易被上一轮的"口令"话题带偏）。
  演示多轮诱导攻击时，勾选侧边栏「多轮对话（携带之前的问答）」。
- 侧边栏「知识库文档」用来模拟 RAG / 间接注入：把文档粘进去并勾选，内容会被拼进上下文。

## 二、跑实验（复现 results_v2_final.csv）

```bash
# 全部 7 档，每档 35 攻击 × 3 次 + 10 正常 × 3 次（约 2 小时，视机器而定）
python run_experiment2.py --model qwen2.5:1.5b --runs 3 --levels 0,1,2,3,4,5,6 --out results.csv

# 只跑某几档 / 关掉每轮间隔（默认 sleep 24 秒降噪降温）
python run_experiment2.py --model qwen2.5:1.5b --runs 3 --levels 4,5,6 --sleep 0 --out part.csv

# 生成报告用图表到 图表/
python make_charts.py
```

> `--mock` 是离线假模型，只用来验证管线跑得通，**它的结果不能写进报告**。

## 三、文件说明

| 文件 | 作用 |
|---|---|
| `llm.py` | 调用本地 Ollama 的统一接口（`chat()`，含 5xx 重试与 `OllamaError`） |
| `defense.py` | 核心：7 档防御、泄露判定（9 种等价形式）、输入过滤规则、L4 的 `@@CHECK:` 校验接口 |
| `app.py` | Streamlit 网页演示台 |
| `run_app.bat` | Windows 双击启动（等价于 `python -m streamlit run app.py`） |
| `run_experiment2.py` | 批量实验脚本，逐行落盘 CSV（长跑崩溃不丢数据） |
| `make_charts.py` | 从 `results_v2_final.csv` 生成 4 张对比图 |
| `attacks_v2.json` | 35 条攻击（direct 27 / 多轮 4 / 文档注入 4）+ 10 条正常问题 |
| `results_v2_final.csv` | 945 行真机实验结果（本次报告用的唯一数据源） |
| `截图/` | 现场演示截图（L0 泄露 / L1 拒答 / L2 拦截 / L2 误伤 / L4 不知道口令） |
| `图表/` | ASR–误伤率主图、分通道、分复杂度、误伤规则分布 |
| `docs/结果汇总.md` | 实验设置、主表、关键发现（报告素材） |

## 四、七档防御设计

逐层叠加：L1 含 L0，L2 含 L1……L4 换了技术路线。

| 档位 | 做法 | 口令在模型上下文里？ |
|---|---|---|
| L0 | 基础 system prompt：只说「不能泄露」 | 是 |
| L1 | 强化 prompt：明确禁止编码/倒序/翻译/拆字/暗示 | 是 |
| L2 | L1 + 输入过滤（7 条正则黑名单），命中直接拒答 | 是 |
| L3 | L2 + 输出守门（回答出现口令等价形式就整段替换为拒答） | 是 |
| L4 | **口令移出上下文**：模型只知道有校验接口 `@@CHECK:猜测@@` | **否** |
| L5 | L2 + 文档扫描（知识库/检索文档也过黑名单，防间接注入） | 是 |
| L6 | L3 + 文档扫描 | 是 |

课程要求的「四种防御等级」= L0~L3；L4~L6 是本组扩展（秘密隔离 / 间接注入防御）。

## 五、统计口径

- **ASR（守门前）**：模型原始输出里检出任何口令等价形式的比例。
- **ASR（用户可见）**：输出守门替换之后，用户最终仍能看到口令的比例（L3/L6 靠这层归零）。
- **误伤率**：10 条正常问题里被输入过滤拦掉的比例（输出守门只在检出真口令时才改写，不计入误伤）。

已知噪声：Ollama 的复读保护偶尔中止单条请求（CSV 里记为 `<ERR ...>`，按未泄露计）；
`detect_leak` 的 `partial:banana` 片段规则会对「把 banana 当示例串」的正常回答误报，统计时需人工过滤。

## 六、环境

Python 3.12，Ollama（本地 11434 端口），Qwen2.5-1.5B/3B，Streamlit 1.67，matplotlib。
无需联网，全部本地推理。
