@echo off
setlocal
call "%~dp0env.cmd"
.venv\Scripts\python art\textures.py || exit /b 1
call "%~dp0reimport.cmd"
