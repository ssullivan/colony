@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" if exist Local\rotation-study-1\rotation_report.json (
    .venv\Scripts\python.exe python\propulsion_view.py Local\rotation-study-1 --replay
    exit /b
)
if "%~1"=="" (
    .venv\Scripts\python.exe python\propulsion_view.py Local\propulsion-rotating-2 --replay
) else (
    .venv\Scripts\python.exe python\propulsion_view.py %*
)
