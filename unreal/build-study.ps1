$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$dst = Join-Path $PSScriptRoot "Local\Study"
New-Item -ItemType Directory -Path $dst -Force | Out-Null
foreach ($item in 'Content','Source','Config','Colony.uproject','build.cmd','env.cmd','run.cmd') {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $item) -Destination $dst -Recurse -Force
}
Push-Location $dst
try {
    # Separate project binaries, never hot reload into the interactive session.
    (Get-Content build.cmd).Replace("-WaitMutex","-WaitMutex -NoHotReloadFromIDE").Replace("MaxParallelActions=5","MaxParallelActions=2") | Set-Content -Encoding ascii build.cmd
    .\build.cmd
    if ($LASTEXITCODE) { throw "Study worker compilation failed" }
} finally { Pop-Location }
