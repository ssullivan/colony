@echo off
setlocal
cd /d "%~dp0"
if not exist Local mkdir Local
if not defined VSCMD_VER (
    for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do call "%%i\VC\Auxiliary\Build\vcvars64.bat"
)
set "TORCH=%CD%\.venv\Lib\site-packages\torch"
cl /nologo /O2 /MD /EHsc /std:c++20 /LD /bigobj /I"%TORCH%\include" python\drive_kernel.cpp /FoLocal\drive_kernel.obj /FeLocal\drive_kernel.dll /link /LIBPATH:"%TORCH%\lib" torch_cpu.lib c10.lib
exit /b %errorlevel%
