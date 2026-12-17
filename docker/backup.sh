#!/bin/sh
# Sauvegarde de Micromaint : base (pg_dump, format compressé) + fichiers joints.
# Lancement manuel : docker compose -f docker/compose.yml exec backup sh /backup.sh
set -e
STAMP=$(date +%Y-%m-%d_%H%M)
mkdir -p /backups
pg_dump -Fc -f "/backups/micromaint_${STAMP}.dump"
tar -czf "/backups/fichiers_${STAMP}.tar.gz" -C /data files 2>/dev/null || true
find /backups -name 'micromaint_*.dump' -mtime +"${KEEP_DAYS:-30}" -delete
find /backups -name 'fichiers_*.tar.gz' -mtime +"${KEEP_DAYS:-30}" -delete
echo "Sauvegarde terminée : micromaint_${STAMP}.dump"
