@echo off
setlocal
cd /d "%~dp0Local\Study"
call run.cmd -StudyWorker -BatchFish -RenderOffscreen -WatchTraining -Lockstep -NoSound -unattended -NoLiveCoding -ResX=320 -ResY=200 -NoSplash -NoVSync -LabSeconds=5400 %*
