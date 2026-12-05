param(
    [ValidateSet('Start', 'Status')]
    [string]$Action = 'Status'
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$output = Join-Path $workspace 'artifacts/level-search-x100'
$progressPath = Join-Path $output 'progress.json'
$pidPath = Join-Path $output 'worker.json'

$progress = if (Test-Path -LiteralPath $progressPath) {
    Get-Content -Raw -LiteralPath $progressPath | ConvertFrom-Json
}
$worker = if (Test-Path -LiteralPath $pidPath) {
    Get-Content -Raw -LiteralPath $pidPath | ConvertFrom-Json
}
$process = if ($worker) { Get-Process -Id $worker.pid -ErrorAction SilentlyContinue }
$running = $process -and ($process.StartTime.ToUniversalTime().Ticks.ToString() -eq $worker.started)

if ($Action -eq 'Start' -and !$running -and $progress.stage -ne 'finished') {
    New-Item -ItemType Directory -Force -Path $output | Out-Null
    $workerArguments = 'scripts/generate-levels.mjs --profile general --cases 2460000 --units 15 --jobs 10 --verify 24 --out artifacts/level-search-x100'
    $process = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList $workerArguments -WorkingDirectory $workspace `
        -WindowStyle Hidden -RedirectStandardOutput (Join-Path $output 'search.log') `
        -RedirectStandardError (Join-Path $output 'errors.log') -PassThru
    @{
        pid = $process.Id
        started = $process.StartTime.ToUniversalTime().Ticks.ToString()
    } | ConvertTo-Json | Set-Content -LiteralPath $pidPath -Encoding utf8
    $running = $true
}

$stage = if ($progress.stage -eq 'finished') { 'terminée' } elseif ($running) { 'en cours' } else { 'arrêtée' }
[pscustomobject]@{
    Campagne = $stage
    Processus = if ($running) { $process.Id }
    CasExamines = [int]$progress.completed
    CasPrevus = 2460000
    Pourcentage = [double]$progress.percent
    MeilleurNombreDeManoeuvres = [int]$progress.maxMoves
    DerniereSauvegarde = $progress.updated
    Resultats = $progressPath
} | Format-List
