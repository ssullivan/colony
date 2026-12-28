@echo off
cd /d "%~dp0"
if not defined UE_ROOT set "UE_ROOT=D:\UE_5.8"
if not exist Local\Temp mkdir Local\Temp
set "TEMP=%CD%\Local\Temp"
set "TMP=%TEMP%"
set "UE-LocalDataCachePath=%CD%\Local\DDC"
set "UE-ZenDataPath=%CD%\Local\Zen"
