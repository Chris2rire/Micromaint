# Fonctions communes aux scripts d'installation Windows de Micromaint (PowerShell 5.1 ou plus récent).

$Root = Split-Path -Parent $PSScriptRoot
$ConfigFile = Join-Path $PSScriptRoot "micromaint.env"
$AppDir = Join-Path $Root ".next\standalone"
$LogDir = Join-Path $Root "logs"
$TaskName = "Micromaint"
$BackupTaskName = "Micromaint - sauvegarde"

function Write-Step([string]$Text) { Write-Host ""; Write-Host "==> $Text" -ForegroundColor Cyan }
function Write-Ok([string]$Text) { Write-Host "    OK : $Text" -ForegroundColor Green }
function Write-Warn([string]$Text) { Write-Host "    ATTENTION : $Text" -ForegroundColor Yellow }

# Lance un programme externe et arrête le script s'il échoue.
function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments, [string]$What)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Échec : $What (code $LASTEXITCODE)." }
}

function New-RandomPassword([int]$Length = 24) {
    $chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    $bytes = New-Object byte[] $Length
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return -join ($bytes | ForEach-Object { $chars[$_ % $chars.Length] })
}

function ConvertTo-PlainText([System.Security.SecureString]$Secure) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

# Dossier bin de PostgreSQL (la version la plus récente installée).
function Find-PgBin {
    $candidates = @()
    foreach ($base in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
        if ($base -and (Test-Path (Join-Path $base "PostgreSQL"))) {
            $candidates += Get-ChildItem (Join-Path $base "PostgreSQL") -Directory |
                Where-Object { Test-Path (Join-Path $_.FullName "bin\psql.exe") }
        }
    }
    if ($candidates.Count -eq 0) { return $null }
    $best = $candidates | Sort-Object { [double]($_.Name -replace "[^0-9.]", "") } -Descending | Select-Object -First 1
    return (Join-Path $best.FullName "bin")
}

# Lit windows\micromaint.env (CLE=valeur) et place les valeurs dans l'environnement du processus.
function Import-MicromaintConfig {
    if (-not (Test-Path $ConfigFile)) { throw "Fichier de configuration introuvable : $ConfigFile. Lancez d'abord install.ps1." }
    foreach ($line in Get-Content -Path $ConfigFile -Encoding UTF8) {
        $l = $line.Trim()
        if ($l -eq "" -or $l.StartsWith("#")) { continue }
        $i = $l.IndexOf("=")
        if ($i -lt 1) { continue }
        Set-Item -Path ("env:" + $l.Substring(0, $i).Trim()) -Value $l.Substring($i + 1).Trim()
    }
}

function Get-ConfigValue([string]$Key) {
    if (-not (Test-Path $ConfigFile)) { return $null }
    foreach ($line in Get-Content -Path $ConfigFile -Encoding UTF8) {
        if ($line -match "^\s*$([regex]::Escape($Key))\s*=(.*)$") { return $Matches[1].Trim() }
    }
    return $null
}

# Décompose DATABASE_URL (postgres://utilisateur:motdepasse@hote:port/base).
function Get-DbParts {
    if ($env:DATABASE_URL -notmatch "^postgres(?:ql)?://([^:]+):([^@]+)@([^:/]+):(\d+)/([^?]+)") { throw "DATABASE_URL invalide dans $ConfigFile." }
    return @{ User = $Matches[1]; Password = [uri]::UnescapeDataString($Matches[2]); Host = $Matches[3]; Port = $Matches[4]; Name = $Matches[5] }
}

# Arrête Micromaint : la tâche planifiée et le processus Node qu'elle a lancé (PID noté par run.ps1).
function Stop-Micromaint {
    if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
        Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    }
    $pidFile = Join-Path $LogDir "micromaint.pid"
    if (Test-Path $pidFile) {
        $nodePid = [int](Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
        $proc = Get-Process -Id $nodePid -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -eq "node") { Stop-Process -Id $nodePid -Force -ErrorAction SilentlyContinue }
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 2
}

function Start-Micromaint { Start-ScheduledTask -TaskName $TaskName }

# Attend que /api/health réponde (base de données jointe).
function Wait-Healthy([int]$Port, [int]$Seconds = 90) {
    $deadline = (Get-Date).AddSeconds($Seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 -Uri "http://localhost:$Port/api/health"
            if ($r.StatusCode -eq 200) { return $true }
        } catch { Start-Sleep -Seconds 3 }
    }
    return $false
}

# Compilation : dépendances, build Next.js en mode autonome, copie des fichiers statiques.
function Build-Micromaint {
    Push-Location $Root
    # NODE_ENV=production (lu dans micromaint.env) ferait ignorer à npm les outils de compilation
    # (Tailwind, TypeScript…) : on le retire le temps de l'installation et de la compilation.
    $savedNodeEnv = $env:NODE_ENV
    Remove-Item env:NODE_ENV -ErrorAction SilentlyContinue
    Remove-Item env:npm_config_production -ErrorAction SilentlyContinue
    Remove-Item env:npm_config_omit -ErrorAction SilentlyContinue
    try {
        $env:NEXT_TELEMETRY_DISABLED = "1"
        $env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"
        Invoke-Checked "npm.cmd" @("ci", "--include=dev", "--include=optional", "--no-audit", "--no-fund") "installation des dépendances (npm ci)"
        if (-not (Test-Path (Join-Path $Root "node_modules\@tailwindcss\postcss\package.json"))) {
            $omit = "$(& npm.cmd config get omit)".Trim()
            throw "Les outils de compilation n'ont pas été installés (node_modules\@tailwindcss\postcss absent). Réglage npm « omit » actuel : [$omit]. Corrigez avec : npm config delete omit ; npm config delete production ; puis relancez ce script."
        }
        Write-Ok "Dépendances installées"
        # Sous Windows, Turbopack (compilateur par défaut de Next.js 16) ne trouve pas toujours les modules PostCSS :
        # on compile avec webpack, plus lent mais fiable.
        Invoke-Checked "npm.cmd" @("run", "build:webpack") "compilation de Micromaint (npm run build:webpack)"
        $staticDest = Join-Path $AppDir ".next\static"
        if (Test-Path $staticDest) { Remove-Item -Recurse -Force $staticDest }
        Copy-Item -Recurse -Force (Join-Path $Root ".next\static") $staticDest
        $publicDest = Join-Path $AppDir "public"
        if (Test-Path $publicDest) { Remove-Item -Recurse -Force $publicDest }
        Copy-Item -Recurse -Force (Join-Path $Root "public") $publicDest
    } finally {
        if ($savedNodeEnv) { $env:NODE_ENV = $savedNodeEnv }
        Pop-Location
    }
}

function Invoke-Migrations {
    Push-Location $Root
    try { Invoke-Checked $env:NODE_EXE @((Join-Path $Root "scripts\migrate.mjs")) "mise à jour de la base de données" }
    finally { Pop-Location }
}
