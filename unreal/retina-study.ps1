param(
    [string[]]$Arms = @("matched512","base","uniform","warp","combined","matched1024","double"),
    [ValidateSet("initial","rep","clock")][string]$Study = "initial",
    [string]$Resume = "python/runs/school-1798431570914732100/latest.pt",
    [string]$Output = "Local"
)
Set-Location $PSScriptRoot
$ErrorActionPreference="Stop"
$variants=@{
    base="--vision-mode foveated"
    uniform="--vision-mode uniform"
    warp="--vision-mode warped"
    combined="--vision-mode warped --vision-encoder foveated"
    matched1024="--vision-mode warped --vision-encoder matched"
    matched512="--vision-mode warped --vision-encoder matched --retina-source-size 512 --retina-center-scale 0.5"
    double="--vision-mode warped --vision-encoder matched"
}
New-Item -ItemType Directory -Path $Output -Force | Out-Null
foreach ($arm in $Arms) {
    $options=$variants[$arm].Split(" ")
    $prefix = if ($Study -eq 'initial') { "retina" } else { "retina-$Study" }
    $file=Join-Path $Output "$prefix-$arm.log"
    if (Test-Path $file) {throw "$file already exists"}
    $budget = switch ($Study) {
        "initial" {
            if ($arm -eq "double") { "--fish 2 --frames 124 --wall-probe 7 --probe-count 0" }
            else { "--fish 1 --frames 124 --wall-probe 7 --probe-count 2" }
        }
        "rep" { "--fish 2 --frames 110 --main-project --first-slot 3 --experiment-seed 7481 --wall-probe 14 --probe-count 1 --probe-first 88372091" }
        "clock" { "--fish 1 --frames 500 --seconds 22 --main-project --experiment-seed 2605 --probe-count 1 --probe-first 77440921" }
    }
    $budget=$budget.Split(" ")
    .venv\Scripts\python.exe -u python/school.py --resume $Resume --swim-crossing --headless --allow-vision-transfer @budget @options > $file
    if ($LASTEXITCODE) {throw $arm}
    Get-Content $file -Tail 4
    Start-Sleep 3
}
