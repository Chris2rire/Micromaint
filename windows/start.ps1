<#
  Démarre Octopus (et réactive le démarrage automatique avec Windows s'il avait été désactivé).
  Dans PowerShell « en tant qu'administrateur » :  powershell -ExecutionPolicy Bypass -File C:\Octopus\windows\start.ps1
#>
#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-OctopusConfig
Enable-ScheduledTask -TaskName $TaskName | Out-Null
Start-Octopus
if (Wait-Healthy -Port ([int]$env:PORT)) { Write-Host "Octopus fonctionne." -ForegroundColor Green }
else { Write-Warn "Octopus ne répond pas encore. Consultez les fichiers les plus récents de $LogDir."; exit 1 }
