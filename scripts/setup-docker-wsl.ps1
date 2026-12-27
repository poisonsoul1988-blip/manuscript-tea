$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$outputDirectory = Join-Path $projectRoot '.tools\bin'
New-Item -ItemType Directory -Force -Path $outputDirectory | Out-Null
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler /nologo /target:exe ("/out:" + (Join-Path $outputDirectory 'docker.exe')) (Join-Path $PSScriptRoot 'docker-wsl.cs')
if ($LASTEXITCODE -ne 0) { throw 'Could not compile the WSL Docker CLI adapter' }
Write-Output 'Docker CLI adapter is ready. Dot-source scripts/use-local-tools.ps1 to use it.'
