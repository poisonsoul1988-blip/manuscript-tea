$projectRoot = Split-Path -Parent $PSScriptRoot
foreach ($directory in @('.tools\node_modules\bun\bin', '.tools\bin')) {
    $toolDirectory = Join-Path $projectRoot $directory
    if (Test-Path -LiteralPath $toolDirectory) {
        $env:PATH = $toolDirectory + [IO.Path]::PathSeparator + $env:PATH
    }
}
$env:WSL_UTF8 = '1'
