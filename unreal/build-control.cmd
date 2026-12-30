@echo off
setlocal
cd /d "%~dp0"
if not exist Local mkdir Local
if not defined VSCMD_VER (
    for /f "usebackq delims=" %%i in (`"%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath`) do call "%%i\VC\Auxiliary\Build\vcvars64.bat"
)
cl /nologo /O2 /fp:precise /EHsc /std:c++17 /LD python\control_kernels.cpp /FoLocal\control_kernels.obj /FeLocal\control_kernels.dll
if errorlevel 1 exit /b 1
cl /nologo /O2 /fp:precise /EHsc /std:c++17 /openmp /LD python\launch_kernels.cpp /FoLocal\launch_kernels.obj /FeLocal\launch_kernels.dll
exit /b %errorlevel%
