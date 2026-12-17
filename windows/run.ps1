# Lance Micromaint et le relance s'il s'arrête. Exécuté au démarrage du serveur par la tâche planifiée « Micromaint ».
# Ne pas lancer à la main pendant que la tâche tourne (le port serait déjà occupé).

$ErrorActionPreference = "Continue"
. "$PSScriptRoot\common.ps1"
Import-MicromaintConfig
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$pidFile = Join-Path $LogDir "micromaint.pid"

while ($true) {
    $stamp = Get-Date -Format "yyyy-MM-dd_HHmmss"
    $out = Join-Path $LogDir "micromaint_$stamp.log"
    $err = Join-Path $LogDir "micromaint_${stamp}_erreurs.log"
    try {
        $p = Start-Process -FilePath $env:NODE_EXE -ArgumentList "server.js" -WorkingDirectory $AppDir `
            -NoNewWindow -PassThru -RedirectStandardOutput $out -RedirectStandardError $err
        $null = $p.Handle  # nécessaire pour lire le code de sortie ensuite
        Set-Content -Path $pidFile -Value $p.Id
        $p.WaitForExit()
        $code = $p.ExitCode
    } catch {
        $code = "lancement impossible : $($_.Exception.Message)"
    }
    Add-Content -Path (Join-Path $LogDir "redemarrages.log") -Value "$(Get-Date -Format s) Micromaint s'est arrêté (code $code). Relance dans 10 s."
    Start-Sleep -Seconds 10
}
