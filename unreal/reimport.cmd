@echo off
setlocal
call "%~dp0env.cmd"
"%UE_ROOT%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%CD%\Colony.uproject" -run=pythonscript -script="%CD%\art\import_materials.py" -unattended -nullrhi -ddc=InstalledNoZenLocalFallback -NoSound -NoLiveCoding
