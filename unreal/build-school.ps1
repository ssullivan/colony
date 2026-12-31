param([switch]$ContactAudit,[switch]$FineSpin)
$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$dst = Join-Path $PSScriptRoot "Local\SchoolV2"
if ($ContactAudit) { $dst = Join-Path $PSScriptRoot "Local\ContactAudit" }
if ($FineSpin) {
    if ($ContactAudit) { throw "Choose one isolated worker" }
    $dst = Join-Path $PSScriptRoot "Local\FineSpin"
}
New-Item -ItemType Directory -Path $dst -Force | Out-Null
foreach ($item in 'Content','Shaders','Source','Config','Colony.uproject','build.cmd','env.cmd','run.cmd') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $item) -Destination $dst -Recurse -Force
}
Push-Location $dst
try {
    # Separate project binaries, never hot reload into the interactive session.
    (Get-Content build.cmd).Replace("-WaitMutex","-WaitMutex -NoHotReloadFromIDE -gather").Replace("MaxParallelActions=5","MaxParallelActions=2") | Set-Content -Encoding ascii build.cmd
    .\build.cmd
    if ($LASTEXITCODE) { throw "School compilation failed" }
} finally { Pop-Location }
