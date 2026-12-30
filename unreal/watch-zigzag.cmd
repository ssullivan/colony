@echo off
setlocal
cd /d "%~dp0"
rem Play the frozen current and retrained fish in a visible Unreal window.
set "candidate=python\runs\school-1798483780896427400\latest.pt"
set "current=python\runs\school-1798466193983117700\latest.pt"
if not "%~1"=="" set "candidate=%~1"
if not "%~2"=="" set "current=%~2"
.venv\Scripts\python.exe -u python\eval_fovea.py "%candidate%" --against "%current%" --tracker current --multi-reef --compare-routes --targets mixed --first 1723000000 --count 4 --slot 0 --target-path zigzag --watch-tracker
exit /b %errorlevel%
