$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'use-local-tools.ps1')
Push-Location $projectRoot
try {
    $applications = @(
        @{ Name='backend'; Port=3000; Script='start:raw' },
        @{ Name='scheduler'; Script='start:scheduler' },
        @{ Name='webapp'; Port=5173; Script='dev' },
        @{ Name='website'; Port=4321; Script='dev' }
    )
    foreach ($application in $applications | Where-Object { $_.ContainsKey('Port') }) {
        $probe = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $application.Port)
        try { $probe.Start() } finally { $probe.Stop() }
    }
    & (Join-Path $PSScriptRoot 'start-docker-wsl.ps1')
    $bunExecutable = (Get-Command bun).Source
    $records = @()
    foreach ($application in $applications) {
        $process = Start-Process -FilePath $bunExecutable -WindowStyle Hidden -WorkingDirectory $projectRoot -ArgumentList @('run','--cwd',$application.Name,$application.Script) -RedirectStandardOutput (Join-Path $projectRoot ('.tools/' + $application.Name + '.stdout.log')) -RedirectStandardError (Join-Path $projectRoot ('.tools/' + $application.Name + '.stderr.log')) -PassThru
        $records += @{ Name=$application.Name; ProcessId=$process.Id; StartedAt=$process.StartTime.ToUniversalTime().ToString('o') }
        $records | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $projectRoot '.tools/local-processes.json')
        $process.Refresh()
        if ($process.HasExited) { throw "The $($application.Name) process exited during startup. Check its local logs." }
    }
    Write-Output 'Site: http://127.0.0.1:4321/'
    Write-Output 'Administration: http://127.0.0.1:4321/app/admin'
} finally { Pop-Location }
