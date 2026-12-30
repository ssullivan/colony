@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" (
    echo Usage: rotate.cmd Local\new-run [--first SEED] [--repeats N] [--rotation-period SEC] [--rotation-path PATH] [--previous-rotation]
    exit /b 2
)
.venv\Scripts\python.exe -u python\open_water.py python/runs/school-1798485901454086700/latest.pt %* ^
    --network python/runs/joint-1/latest.pt --physical --contact-network python/runs/physical-1/latest.pt ^
    --dynamics python/runs/motor-dynamics-1/latest.pt --memory python/runs/gap-memory-1/latest.pt --gap-only ^
    --timing python/runs/lead-1/latest.pt --parallel-drives --control-priority ^
    --strategic python/runs/strategic-1/latest.pt --retarget python/runs/reach-1/latest.pt ^
    --course python/runs/course-2/latest.pt --propulsion python/runs/surge-1/latest.pt ^
    --boundary python/runs/boundary-2/latest.pt --boundary-world python/runs/school-1798554763054310800/latest.pt ^
    --hybrid-world python/runs/school-1798556952534389800/latest.pt --rotating
if errorlevel 1 exit /b 1
if exist "%~1\interception.json" exit /b 0
if exist "%~1\replay.json" exit /b 0
.venv\Scripts\python.exe python\rotation_report.py "%~1"
exit /b %errorlevel%
