<#
  Arrête Octopus (jusqu'au prochain démarrage du serveur, ou jusqu'à start.ps1).
  Dans PowerShell « en tant qu'administrateur » :  powershell -ExecutionPolicy Bypass -File C:\Octopus\windows\stop.ps1
  Ajoutez -Disable pour qu'Octopus ne redémarre plus avec Windows.
#>
#Requires -RunAsAdministrator
param([switch]$Disable)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Stop-Octopus
if ($Disable) {
    Disable-ScheduledTask -TaskName $TaskName | Out-Null
    Write-Host "Octopus est arrêté et ne redémarrera plus avec Windows (relancer : start.ps1)." -ForegroundColor Green
} else {
    Write-Host "Octopus est arrêté. Il redémarrera au prochain démarrage du serveur (ou avec start.ps1)." -ForegroundColor Green
}
