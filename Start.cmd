@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist .venv\Scripts\python.exe (
    .venv\Scripts\python.exe run_console.py %*
) else (
    python run_console.py %*
)
if errorlevel 1 pause
