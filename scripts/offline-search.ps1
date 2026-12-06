param(
    [ValidateSet('Start', 'Status')]
    [string]$Action = 'Status',
    [ValidateSet('Both', 'Similarity', 'Consists')]
    [string]$Task = 'Both'
)

$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$jobs = @(
    @{ name = 'Similarity'; output = 'artifacts/puzzle-similarity'; arguments = 'scripts/compare-puzzles.mjs' },
    @{ name = 'Consists'; output = 'artifacts/level-search-consists'; arguments = 'scripts/generate-levels.mjs --profile general --metric consists --cases 300000 --units 14 --jobs 6 --goals 32 --verify 24 --out artifacts/level-search-consists' }
)

function Read-JsonFile($Path) {
    if (Test-Path -LiteralPath $Path) { Get-Content -Raw -LiteralPath $Path | ConvertFrom-Json }
}

foreach ($job in $jobs) {
    if ($Task -ne 'Both' -and $Task -ne $job.name) { continue }
    $output = Join-Path $workspace $job.output
    $progressPath = Join-Path $output 'progress.json'
    $pidPath = Join-Path $output 'worker.json'
    $progress = Read-JsonFile $progressPath
    $worker = Read-JsonFile $pidPath
    $process = if ($worker) { Get-Process -Id $worker.pid -ErrorAction SilentlyContinue }
    $running = $process -and ($process.StartTime.ToUniversalTime().Ticks.ToString() -eq $worker.started)

    if ($Action -eq 'Start' -and !$running -and $progress.stage -ne 'finished') {
        New-Item -ItemType Directory -Force -Path $output | Out-Null
        $process = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList $job.arguments -WorkingDirectory $workspace `
            -WindowStyle Hidden -RedirectStandardOutput (Join-Path $output 'search.log') `
            -RedirectStandardError (Join-Path $output 'errors.log') -PassThru
        @{ pid = $process.Id; started = $process.StartTime.ToUniversalTime().Ticks.ToString() } |
            ConvertTo-Json | Set-Content -LiteralPath $pidPath -Encoding utf8
        $running = $true
    }

    [pscustomobject]@{
        Recherche = $job.name
        État = if ($progress.stage -eq 'finished') { 'terminée' } elseif ($running) { 'en cours' } else { 'arrêtée' }
        Processus = if ($running) { $process.Id }
        CasExaminés = [int]$progress.completed
        CasPrévus = if ($progress) { $progress.planned } elseif ($job.name -eq 'Consists') { 300000 }
        Pourcentage = [double]$progress.percent
        CasAvecPont = $progress.bridgeCases
        Records = if ($progress.recordsByWagons) {
            ($progress.recordsByWagons.PSObject.Properties | ForEach-Object { "{0} wagon(s) : {1}" -f $_.Name, $_.Value.moves }) -join ' · '
        }
        DernièreSauvegarde = $progress.updated
        Résultats = $progressPath
    } | Format-List
}
