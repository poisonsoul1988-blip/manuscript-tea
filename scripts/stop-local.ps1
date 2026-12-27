$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$recordFile = Join-Path $projectRoot '.tools/local-processes.json'
if (-not (Test-Path -LiteralPath $recordFile)) { return }
foreach ($record in (Get-Content -LiteralPath $recordFile -Raw | ConvertFrom-Json -DateKind String)) {
    $process = Get-Process -Id $record.ProcessId -ErrorAction SilentlyContinue
    if ($process -and $process.StartTime.ToUniversalTime().ToString('o') -eq $record.StartedAt) {
        $process.Kill($true)
        $process.WaitForExit()
    }
}
Remove-Item -LiteralPath $recordFile
