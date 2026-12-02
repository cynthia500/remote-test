@echo off
chcp 65001 >nul
set "MODEL_NAME=%~1"
if not defined MODEL_NAME set "MODEL_NAME=qwen2.5:1.5b"
ollama pull "%MODEL_NAME%"
pause
