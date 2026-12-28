@echo off
setlocal
call "%~dp0env.cmd"
call "%UE_ROOT%\Engine\Build\BatchFiles\Build.bat" ColonyEditor Win64 Development -Project="%CD%\Colony.uproject" -WaitMutex -NoUBA -MaxParallelActions=5 -Log="%CD%\Local\Build.log"
