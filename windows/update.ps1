<#
  Mise à jour d'Octopus sur le serveur Windows.

  1. Remplacez les fichiers du dossier Octopus par la nouvelle version (git pull, ou nouvelle archive ZIP
     décompressée par-dessus). Ne supprimez pas windows\octopus.env ni le dossier logs.
  2. Dans PowerShell « en tant qu'administrateur » :
       cd C:\Octopus
       powershell -ExecutionPolicy Bypass -File .\windows\update.ps1

  Le script sauvegarde la base, arrête Octopus, recompile, met à jour la base puis relance.

  Option -SansBase : ne touche pas du tout à la base de données (ni sauvegarde, ni migration).
  À utiliser uniquement pour une version qui n'apporte pas de nouveau fichier dans db\migrations :
  le script le vérifie et s'arrête sinon.
       powershell -ExecutionPolicy Bypass -File .\windows\update.ps1 -SansBase
#>
#Requires -RunAsAdministrator
param([switch]$SansBase)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-OctopusConfig

if ($SansBase) {
    # La nouvelle version ne doit pas attendre de changement de structure de la base.
    $known = @("0001_init.sql", "0002_import.sql")
    $found = @(Get-ChildItem (Join-Path $Root "db\migrations") -Filter "*.sql" | ForEach-Object { $_.Name })
    $new = @($found | Where-Object { $known -notcontains $_ })
    if ($new.Count -gt 0) {
        throw ("Cette version contient des changements de base de données (" + ($new -join ", ") + ") : relancez sans -SansBase.")
    }
    Write-Ok "Mode sans base : aucune sauvegarde ni modification de la base de données"
} else {
    Write-Step "Sauvegarde avant mise à jour"
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "backup.ps1")
    if ($LASTEXITCODE -ne 0) { throw "La sauvegarde a échoué : mise à jour annulée (voir $LogDir\sauvegardes.log)." }
}

Write-Step "Arrêt d'Octopus"
Stop-Octopus
Write-Ok "Arrêté"

try {
    Write-Step "Compilation de la nouvelle version (quelques minutes)"
    Build-Octopus
    if (-not $SansBase) {
        Write-Step "Mise à jour de la base de données"
        Invoke-Migrations
    }
} finally {
    Write-Step "Redémarrage d'Octopus"
    Start-Octopus
}

if (Wait-Healthy -Port ([int]$env:PORT)) {
    Write-Host ""
    Write-Host "Mise à jour terminée : Octopus fonctionne." -ForegroundColor Green
} else {
    Write-Warn "Octopus ne répond pas. Consultez les fichiers les plus récents de $LogDir."
    exit 1
}
