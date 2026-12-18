<#
  Restauration d'une sauvegarde d'Octopus. ATTENTION : remplace toutes les données actuelles.

  Dans PowerShell « en tant qu'administrateur » :
    cd C:\Octopus
    powershell -ExecutionPolicy Bypass -File .\windows\restore.ps1 -File "C:\Octopus-Sauvegardes\octopus_2027-01-15_0200.dump"
#>
#Requires -RunAsAdministrator
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-OctopusConfig

if (-not (Test-Path $File)) { throw "Fichier introuvable : $File" }
$answer = Read-Host "Toutes les données actuelles d'Octopus seront remplacées par celles du $((Get-Item $File).LastWriteTime). Tapez OUI pour continuer"
if ($answer -ne "OUI") { Write-Host "Restauration annulée."; exit 0 }

Write-Step "Sauvegarde de l'état actuel (au cas où)"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "backup.ps1")

Write-Step "Arrêt d'Octopus"
Stop-Octopus

$db = Get-DbParts
$env:PGPASSWORD = $db.Password
try {
    Write-Step "Restauration de $File"
    Invoke-Checked (Join-Path $env:PG_BIN "pg_restore.exe") @("-h", $db.Host, "-p", $db.Port, "-U", $db.User, "-d", $db.Name, "--clean", "--if-exists", "--no-owner", $File) "restauration pg_restore"
    Write-Ok "Données restaurées"
} finally {
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
    Write-Step "Redémarrage d'Octopus"
    Start-Octopus
}

if (Wait-Healthy -Port ([int]$env:PORT)) { Write-Host "Restauration terminée : Octopus fonctionne." -ForegroundColor Green }
else { Write-Warn "Octopus ne répond pas. Consultez $LogDir."; exit 1 }
