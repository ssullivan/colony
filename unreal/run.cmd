@echo off
setlocal
call "%~dp0env.cmd"
"%UE_ROOT%\Engine\Binaries\Win64\UnrealEditor.exe" "%CD%\Colony.uproject" -game -windowed -ResX=1440 -ResY=900 -nosplash -NoLiveCoding -ddc=InstalledNoZenLocalFallback %*
