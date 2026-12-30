@echo off
setlocal
cd /d "%~dp0"
if not exist Local\control_kernels.dll call build-control.cmd
if not exist Local\control_kernels.dll exit /b 1
set "COLONY_FAST=map,reuse,overlap,detector,encode,drive,gaze"
.venv\Scripts\python.exe -u python\eval_fovea.py %*
exit /b %errorlevel%
