# Sauvegarde de la base Micromaint (pg_dump, format compressé). Lancée chaque nuit à 2 h par la tâche
# « Micromaint - sauvegarde ». Lancement manuel possible : clic droit > Exécuter avec PowerShell (en administrateur).

$ErrorActionPreference = "Stop"
. "$PSScriptRoot\common.ps1"
Import-MicromaintConfig
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$journal = Join-Path $LogDir "sauvegardes.log"

try {
    $db = Get-DbParts
    $dir = $env:BACKUP_DIR
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $file = Join-Path $dir ("micromaint_{0}.dump" -f (Get-Date -Format "yyyy-MM-dd_HHmm"))
    $env:PGPASSWORD = $db.Password
    Invoke-Checked (Join-Path $env:PG_BIN "pg_dump.exe") @("-h", $db.Host, "-p", $db.Port, "-U", $db.User, "-Fc", "-f", $file, $db.Name) "sauvegarde pg_dump"
    $size = [math]::Round((Get-Item $file).Length / 1MB, 1)

    # Conservation : on supprime les sauvegardes et les journaux plus anciens que BACKUP_KEEP_DAYS jours.
    $keep = 30
    if ($env:BACKUP_KEEP_DAYS) { $keep = [int]$env:BACKUP_KEEP_DAYS }
    $limit = (Get-Date).AddDays(-$keep)
    Get-ChildItem -Path $dir -Filter "micromaint_*.dump" | Where-Object { $_.LastWriteTime -lt $limit } | Remove-Item -Force
    Get-ChildItem -Path $LogDir -Filter "micromaint_*.log" | Where-Object { $_.LastWriteTime -lt $limit } | Remove-Item -Force

    Add-Content -Path $journal -Value "$(Get-Date -Format s) OK $file ($size Mo)"
    Write-Host "Sauvegarde terminée : $file ($size Mo)"
} catch {
    Add-Content -Path $journal -Value "$(Get-Date -Format s) ÉCHEC $($_.Exception.Message)"
    Write-Error $_
    exit 1
} finally {
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
}
