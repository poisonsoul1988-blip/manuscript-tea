$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'use-local-tools.ps1')
$keeperFile = Join-Path $projectRoot '.tools\wsl-keeper.pid'
$keeperActive = $false
if (Test-Path -LiteralPath $keeperFile) {
    $keeperId = [int](Get-Content -LiteralPath $keeperFile)
    $keeperProcess = Get-CimInstance Win32_Process -Filter "ProcessId=$keeperId" -ErrorAction SilentlyContinue
    $keeperActive = $keeperProcess -and $keeperProcess.Name -eq 'wsl.exe' -and $keeperProcess.CommandLine -like '*Ubuntu-24.04*sleep*infinity*'
}
if (-not $keeperActive) {
    $keeper = Start-Process -FilePath 'wsl.exe' -WindowStyle Hidden -ArgumentList @('--distribution','Ubuntu-24.04','--user','root','--exec','sleep','infinity') -PassThru
    Set-Content -LiteralPath $keeperFile -Value $keeper.Id
}
docker compose --env-file (Join-Path $projectRoot 'backend/.env') --project-directory $projectRoot up -d --wait postgres
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL did not start' }
