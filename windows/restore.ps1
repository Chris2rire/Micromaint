<#
  Restauration d'une sauvegarde de Micromaint. ATTENTION : remplace toutes les données actuelles.

  Dans PowerShell « en tant qu'administrateur » :
    cd C:\Micromaint
    powershell -ExecutionPolicy Bypass -File .\windows\restore.ps1 -File "C:\Micromaint-Sauvegardes\micromaint_2027-01-15_0200.dump"
#>
#Requires -RunAsAdministrator
param([Parameter(Mandatory = $true)][string]$File)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-MicromaintConfig

if (-not (Test-Path $File)) { throw "Fichier introuvable : $File" }
$answer = Read-Host "Toutes les données actuelles de Micromaint seront remplacées par celles du $((Get-Item $File).LastWriteTime). Tapez OUI pour continuer"
if ($answer -ne "OUI") { Write-Host "Restauration annulée."; exit 0 }

Write-Step "Sauvegarde de l'état actuel (au cas où)"
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "backup.ps1")

Write-Step "Arrêt de Micromaint"
Stop-Micromaint

$db = Get-DbParts
$env:PGPASSWORD = $db.Password
try {
    Write-Step "Restauration de $File"
    Invoke-Checked (Join-Path $env:PG_BIN "pg_restore.exe") @("-h", $db.Host, "-p", $db.Port, "-U", $db.User, "-d", $db.Name, "--clean", "--if-exists", "--no-owner", $File) "restauration pg_restore"
    Write-Ok "Données restaurées"
} finally {
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
    Write-Step "Redémarrage de Micromaint"
    Start-Micromaint
}

if (Wait-Healthy -Port ([int]$env:PORT)) { Write-Host "Restauration terminée : Micromaint fonctionne." -ForegroundColor Green }
else { Write-Warn "Micromaint ne répond pas. Consultez $LogDir."; exit 1 }
