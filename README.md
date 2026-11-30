# 守密助教 / Secret Keeper

计算机科学导论课程项目：本地课程问答、L0–L6 策略对照、口令保护和攻防审计。
当前独立网页版在 `frontend/` 与 `backend/` 中；原始 Streamlit 演示及历史实验完整保留在 `legacy/streamlit/`。

## 启动独立网页版

需要 Python 3.10 或以上版本，不需要安装第三方 Python 包，也不需要安装 Node.js。
Windows 用户在仓库根目录双击 `Start.cmd`，或在该目录运行：

```powershell
python -m backend.server
```

浏览器自动打开 `http://127.0.0.1:8765`。保留终端窗口，按 Ctrl+C 停止。
首次启动会生成管理员账号 `admin`，随机初始密码只在终端中显示。普通用户在网页中注册。
用户入口为 `/login`，管理员入口为 `/admin/login`。两种身份同时演示时，请使用普通窗口和无痕窗口。

启动前打开 Ollama，并准备本地模型：

```powershell
ollama pull qwen2.5:1.5b
```

使用已经下载的其他模型时，在同一个 PowerShell 终端设置后启动：

```powershell
$env:TOPIC01_OLLAMA_MODEL = "qwen2.5:7b"
python -m backend.server
```

未找到模型时仍可通过离线课程知识库演示注册、问答和日志功能。
运行数据保存在本地 `data/`，不提交到 GitHub。整理前已有数据库已保留在本机的这个目录中。
新克隆项目的同学会创建自己的数据库和管理员密码。

## 代码按什么功能放置

```text
frontend/                     浏览器界面
  index.html                  页面入口，按顺序加载 JS
  js/
    shared.js                 图标、请求、时间与文本处理
    illustrations.js          登录插画与布局切换
    auth.js                   登录和注册页面
    shell.js                  导航、通用弹窗、页面外壳
    secret-keeper.js           守住口令：聊天、策略选择、多版本回答
    audit.js                  管理总览、攻防日志、筛选和导出入口
    app.js                    页面路由与启动
    session.js                多窗口登录状态同步
  styles.css                  主界面样式
  experiment.css              防护评估页样式
  evidence.css                样本证据样式
backend/                      Python 服务端
  server.py                   HTTP 服务、接口分发、静态资源与启动
  common.py                   HTTP 异常、Cookie 名称和账号展示结构
  auth/routes.py              注册、登录、身份与角色校验
  secret_keeper/
    policies.py               守住口令：七档策略、输入/输出保护、遮蔽
    knowledge.py              课程讲义、检索与离线答复
    service.py                策略执行与模型调用编排
    routes.py                 聊天接口、分策略历史、答案和日志的事务保存
  llm.py                      Ollama 检测与模型请求
  audit/routes.py             攻防日志：管理员查询、分页、筛选、CSV 导出
  database/storage.py         SQLite 表结构、账号会话、审计记录和统计
  experiments/                评估、样本回放、实验页渲染和重新测量
experiments/evidence/         已采集的公开教学样本及历史判定数据
docs/                         使用说明和原技术报告
legacy/streamlit/             原 Streamlit 程序、CSV、图表和演示截图
tests/                        使用临时数据库的 HTTP 集成测试
Start.cmd                     独立网页启动入口
app.py / run_app.bat          兼容原先的 Streamlit 启动入口
```

前端和后端由同一个本地服务提供，不需要分别启动两个服务器。
前端脚本暂时使用按顺序加载的经典脚本，共享通用函数；修改加载顺序时需同步检查依赖。
管理员评估页面仍由 `backend/experiments/page.py` 生成，其浏览器样式放在 `frontend/`。

## 启动原 Streamlit 演示版

在仓库根目录执行，原来的启动命令仍然有效：

```powershell
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

历史批量实验和绘图命令请先进入 `legacy/streamlit/`，按该目录的 README 操作。
原 Streamlit 版与独立网页版的 L0–L6 实现含义并不完全相同，历史统计口径保持原样。

## 开发验证

```powershell
python -B -m unittest discover -s tests -v
```

测试不需要 Ollama，会创建独立临时数据库，不读写个人账号和聊天记录。
重新采集真实模型公开样本：`python -m backend.experiments.measure`。
管理员密码重置：`python -m backend.server --reset-admin`。

完整操作说明见 [使用说明](docs/使用说明.md)。`docs/技术报告.pdf` 是原提交报告，描述的是整理前的文件路径。
本次只整理实现位置与模块依赖，原实验样本、CSV、图表和报告内容保持原样。
