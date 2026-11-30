@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动网页演示台，浏览器会自动打开 http://localhost:8501
echo 关闭本窗口即可停止服务。
python -m streamlit run app.py
pause
