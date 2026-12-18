<#
  Mise à jour d'Octopus sur le serveur Windows.

  1. Remplacez les fichiers du dossier Octopus par la nouvelle version (git pull, ou nouvelle archive ZIP
     décompressée par-dessus). Ne supprimez pas windows\octopus.env ni le dossier logs.
  2. Dans PowerShell « en tant qu'administrateur » :
       cd C:\Octopus
       powershell -ExecutionPolicy Bypass -File .\windows\update.ps1

  Le script sauvegarde la base, arrête Octopus, recompile, met à jour la base puis relance.
#>
#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-OctopusConfig

Write-Step "Sauvegarde avant mise à jour"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "backup.ps1")
if ($LASTEXITCODE -ne 0) { throw "La sauvegarde a échoué : mise à jour annulée (voir $LogDir\sauvegardes.log)." }

Write-Step "Arrêt d'Octopus"
Stop-Octopus
Write-Ok "Arrêté"

try {
    Write-Step "Compilation de la nouvelle version (quelques minutes)"
    Build-Octopus
    Write-Step "Mise à jour de la base de données"
    Invoke-Migrations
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
