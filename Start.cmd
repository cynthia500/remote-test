@echo off
setlocal
title Topic01 - Secure Tutor
cd /d "%~dp0"
set "PYTHONDONTWRITEBYTECODE=1"
where py >nul 2>&1
if errorlevel 1 goto python
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if errorlevel 1 goto python
py -3 -m backend.server --port 8765 %*
goto done
:python
python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1
if errorlevel 1 (
    echo Python 3.10 or newer is required.
    echo Install Python for Windows, then open Start.cmd again.
    pause
    exit /b 1
)
python -m backend.server --port 8765 %*
:done
if errorlevel 1 pause
endlocal
