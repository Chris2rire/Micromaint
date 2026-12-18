<#
  Installation d'Octopus sur un serveur Windows, sans Docker (ex. : PIE-MAINT).

  Prérequis (voir docs/INSTALLATION-WINDOWS.md) :
    - Node.js 22 LTS (ou plus récent) installé ;
    - PostgreSQL 16 (ou plus récent) installé, avec le mot de passe du compte « postgres » ;
    - le dossier Octopus décompressé (ex. : C:\Octopus) ;
    - un accès à Internet pendant l'installation (téléchargement des dépendances).

  Lancement, dans PowerShell ouvert « en tant qu'administrateur » :
    cd C:\Octopus
    powershell -ExecutionPolicy Bypass -File .\windows\install.ps1

  Options : -Port 8080 (si le port 80 est déjà pris) -BackupDir "D:\Sauvegardes\Octopus"
  Le script peut être relancé sans risque : il réutilise la configuration existante.
#>
#Requires -RunAsAdministrator
[CmdletBinding()]
param(
    [int]$Port = 0,
    [string]$BackupDir = ""
)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"

Write-Host "Installation d'Octopus dans $Root" -ForegroundColor White

# ---------------------------------------------------------------- 1. Vérifications
Write-Step "Vérification des prérequis"
$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) { throw "Node.js est introuvable. Installez Node.js 22 LTS (https://nodejs.org), fermez puis rouvrez PowerShell, et relancez ce script." }
$nodeVersion = (& $nodeCmd.Source -v).TrimStart("v")
$nodeMajor = [int]($nodeVersion.Split(".")[0])
$nodeMinor = [int]($nodeVersion.Split(".")[1])
if ($nodeMajor -lt 20 -or ($nodeMajor -eq 20 -and $nodeMinor -lt 9)) { throw "Node.js $nodeVersion est trop ancien : il faut la version 22 LTS (20.9 au minimum)." }
Write-Ok "Node.js $nodeVersion ($($nodeCmd.Source))"
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw "npm est introuvable : réinstallez Node.js en gardant l'option « npm package manager »." }

$pgBin = Find-PgBin
if (-not $pgBin) { throw "PostgreSQL est introuvable dans Program Files. Installez PostgreSQL 16 (https://www.postgresql.org/download/windows/) puis relancez ce script." }
$psql = Join-Path $pgBin "psql.exe"
Write-Ok "PostgreSQL : $pgBin"

# Les modules natifs de compilation (lightningcss, Tailwind) ont besoin du runtime Visual C++ 2015-2022 (x64).
$sys32 = Join-Path $env:WINDIR "System32"
if (-not ((Test-Path (Join-Path $sys32 "vcruntime140.dll")) -and (Test-Path (Join-Path $sys32 "msvcp140.dll")) -and (Test-Path (Join-Path $sys32 "vcruntime140_1.dll")))) {
    Write-Warn "Le runtime Microsoft Visual C++ (x64) est absent : installation automatique."
    $vcFile = Join-Path $env:TEMP "vc_redist.x64.exe"
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri "https://aka.ms/vs/17/release/vc_redist.x64.exe" -OutFile $vcFile
    $vc = Start-Process -FilePath $vcFile -ArgumentList "/install", "/quiet", "/norestart" -Wait -PassThru
    if ($vc.ExitCode -notin @(0, 1638, 3010)) { throw "Échec de l'installation du runtime Visual C++ (code $($vc.ExitCode)). Installez-le à la main : https://aka.ms/vs/17/release/vc_redist.x64.exe" }
    Write-Ok "Runtime Visual C++ installé"
} else {
    Write-Ok "Runtime Visual C++ présent"
}

if (-not (Test-Path (Join-Path $Root "package.json"))) { throw "Ce script doit rester dans le dossier windows d'Octopus (package.json introuvable dans $Root)." }

# Port : paramètre, sinon configuration existante, sinon 80.
if ($Port -eq 0) {
    $existingPort = Get-ConfigValue "PORT"
    if ($existingPort) { $Port = [int]$existingPort } else { $Port = 80 }
}
if (-not $BackupDir) {
    $existingBackup = Get-ConfigValue "BACKUP_DIR"
    if ($existingBackup) { $BackupDir = $existingBackup } else { $BackupDir = "C:\Octopus-Sauvegardes" }
}

# Le port ne doit pas être occupé par un autre logiciel (IIS utilise souvent le port 80).
Stop-Octopus
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) {
    $owner = (Get-Process -Id ($busy | Select-Object -First 1).OwningProcess -ErrorAction SilentlyContinue).ProcessName
    throw "Le port $Port est déjà utilisé par « $owner ». Relancez avec un autre port, par exemple : -Port 8080"
}
Write-Ok "Port $Port libre"

# ---------------------------------------------------------------- 2. Base de données
Write-Step "Base de données"
$dbPassword = $null
$existingUrl = Get-ConfigValue "DATABASE_URL"
if ($existingUrl -and $existingUrl -match "^postgres://octopus:([^@]+)@") { $dbPassword = $Matches[1]; Write-Ok "Configuration existante réutilisée" }
if (-not $dbPassword) { $dbPassword = New-RandomPassword 24 }

$superSecure = Read-Host "Mot de passe du compte « postgres » (choisi à l'installation de PostgreSQL)" -AsSecureString
$env:PGPASSWORD = ConvertTo-PlainText $superSecure
try {
    & $psql -h localhost -U postgres -d postgres -tAc "select 1" | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Connexion à PostgreSQL refusée : vérifiez le mot de passe du compte « postgres » (message ci-dessus)." }
    $roleExists = "$(& $psql -h localhost -U postgres -d postgres -tAc "select 1 from pg_roles where rolname = 'octopus'")".Trim()
    if ($roleExists -eq "1") {
        Invoke-Checked $psql @("-h", "localhost", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qc", "alter role octopus with login password '$dbPassword'") "mise à jour du compte octopus"
        Write-Ok "Compte de base « octopus » mis à jour"
    } else {
        Invoke-Checked $psql @("-h", "localhost", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qc", "create role octopus login password '$dbPassword'") "création du compte octopus"
        Write-Ok "Compte de base « octopus » créé"
    }
    $dbExists = "$(& $psql -h localhost -U postgres -d postgres -tAc "select 1 from pg_database where datname = 'octopus'")".Trim()
    if ($dbExists -ne "1") {
        Invoke-Checked $psql @("-h", "localhost", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qc", "create database octopus owner octopus encoding 'UTF8' template template0") "création de la base octopus"
        Write-Ok "Base « octopus » créée"
    } else {
        Write-Ok "Base « octopus » déjà présente (données conservées)"
    }
} finally {
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------- 3. Configuration
Write-Step "Configuration"
$config = @"
# Configuration d'Octopus (créée par install.ps1). Contient le mot de passe de la base : ne pas partager.
DATABASE_URL=postgres://octopus:$dbPassword@localhost:5432/octopus
PORT=$Port
HOSTNAME=0.0.0.0
NODE_ENV=production
NEXT_TELEMETRY_DISABLED=1
NEXT_PUBLIC_TZ=Europe/Paris
# Octopus est servi en HTTP sur le réseau local : les cookies ne sont pas marqués « Secure ».
SESSION_SECURE=false
NODE_EXE=$($nodeCmd.Source)
PG_BIN=$pgBin
BACKUP_DIR=$BackupDir
BACKUP_KEEP_DAYS=30
"@
Set-Content -Path $ConfigFile -Value $config -Encoding UTF8
# Seuls les administrateurs et le compte SYSTEM peuvent lire ce fichier (SID, indépendants de la langue de Windows).
& icacls.exe $ConfigFile /inheritance:r /grant:r "*S-1-5-32-544:(F)" "*S-1-5-18:(F)" | Out-Null
Write-Ok $ConfigFile
Import-OctopusConfig

# ---------------------------------------------------------------- 4. Compilation
Write-Step "Téléchargement des dépendances et compilation (quelques minutes)"
Build-Octopus
Write-Ok "Octopus compilé"

# ---------------------------------------------------------------- 5. Tables et premier administrateur
Write-Step "Création des tables et du premier administrateur"
Invoke-Migrations
$adminCount = 0
$env:PGPASSWORD = $dbPassword
try { $adminCount = [int]("$(& $psql -h localhost -U octopus -d octopus -tAc "select count(*) from users")".Trim()) }
finally { Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue }
if ($adminCount -eq 0) {
    do {
        $a1 = ConvertTo-PlainText (Read-Host "Choisissez le mot de passe du compte « admin » d'Octopus (8 caractères au minimum)" -AsSecureString)
        $a2 = ConvertTo-PlainText (Read-Host "Retapez-le" -AsSecureString)
        if ($a1 -ne $a2) { Write-Warn "Les deux saisies sont différentes." }
        elseif ($a1.Length -lt 8) { Write-Warn "8 caractères au minimum." }
    } while ($a1 -ne $a2 -or $a1.Length -lt 8)
    $env:ADMIN_PASSWORD = $a1
    try {
        Push-Location $Root
        Invoke-Checked $env:NODE_EXE @((Join-Path $Root "scripts\create-admin.mjs")) "création du compte admin"
    } finally { Pop-Location; Remove-Item env:ADMIN_PASSWORD -ErrorAction SilentlyContinue }
} else {
    Write-Ok "Des utilisateurs existent déjà : aucun compte créé"
}

# ---------------------------------------------------------------- 6. Démarrage automatique
Write-Step "Démarrage automatique avec Windows"
$runAction = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\run.ps1`"" -WorkingDirectory $Root
$system = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
$runSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $TaskName -Action $runAction -Trigger (New-ScheduledTaskTrigger -AtStartup) `
    -Principal $system -Settings $runSettings -Description "Serveur web Octopus (GMAO)" -Force | Out-Null
Write-Ok "Tâche planifiée « $TaskName » (au démarrage, compte SYSTEM)"

$backupAction = New-ScheduledTaskAction -Execute "powershell.exe" `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\backup.ps1`"" -WorkingDirectory $Root
$backupSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable `
    -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName $BackupTaskName -Action $backupAction -Trigger (New-ScheduledTaskTrigger -Daily -At "02:00") `
    -Principal $system -Settings $backupSettings -Description "Sauvegarde nocturne de la base Octopus" -Force | Out-Null
Write-Ok "Tâche planifiée « $BackupTaskName » (chaque nuit à 2 h, vers $BackupDir)"

# ---------------------------------------------------------------- 7. Pare-feu
Write-Step "Pare-feu Windows"
Get-NetFirewallRule -DisplayName "Octopus*" -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName "Octopus (TCP $Port)" -Direction Inbound -Protocol TCP -LocalPort $Port `
    -Action Allow -Profile Domain, Private | Out-Null
Write-Ok "Port $Port ouvert pour le réseau de l'entreprise (profils Domaine et Privé)"

# ---------------------------------------------------------------- 8. Lancement
Write-Step "Lancement d'Octopus"
Start-Octopus
if (Wait-Healthy -Port $Port) {
    $addr = "http://$($env:COMPUTERNAME.ToLower())"
    if ($Port -ne 80) { $addr += ":$Port" }
    Write-Host ""
    Write-Host "Octopus est installé et démarré." -ForegroundColor Green
    Write-Host "  Adresse pour les utilisateurs : $addr"
    Write-Host "  Compte : admin (mot de passe choisi pendant l'installation)"
    Write-Host "  Journaux : $LogDir"
    Write-Host "  Sauvegardes : $BackupDir (chaque nuit à 2 h)"
} else {
    Write-Warn "Octopus ne répond pas encore. Consultez les fichiers les plus récents de $LogDir."
    exit 1
}
