@echo off
setlocal
call "%~dp0env.cmd"
.venv\Scripts\python.exe python\run.py train %*
