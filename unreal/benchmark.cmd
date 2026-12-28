@echo off
setlocal
call "%~dp0env.cmd"
if /i "%~1"=="policy" (
 .venv\Scripts\python.exe python\run.py benchmark --steps 100
 exit /b
)
call run.cmd -unattended -LabSeconds=30 %*
findstr COLONY_BENCH Saved\Logs\Colony.log
