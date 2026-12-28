@echo off
setlocal
call "%~dp0env.cmd"
.venv\Scripts\python -u python\hierarchy.py %*
