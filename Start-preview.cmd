@echo off
cd /d "%~dp0"
call Start.cmd --port 8027 %*
