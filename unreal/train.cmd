@echo off
setlocal
call "%~dp0env.cmd"
for %%A in (%*) do if /i "%%~A"=="--vision-mode" goto vision
.venv\Scripts\python.exe python\run.py train %*

exit /b %errorlevel%
:vision
.venv\Scripts\python.exe python\school.py %*
