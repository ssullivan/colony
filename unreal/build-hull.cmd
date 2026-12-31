@echo off
setlocal
cd /d "%~dp0"
if not exist Local mkdir Local
if not defined VSCMD_VER (
    for /f "delims=" %%i in ('"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath') do call "%%i\VC\Auxiliary\Build\vcvars64.bat"
)
cl /nologo /O2 /fp:precise /MD /EHsc /std:c++20 /LD python\hull_kernels.cpp /FoLocal\hull_kernels.obj /FeLocal\hull_kernels.dll
exit /b %errorlevel%
