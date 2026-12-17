#!/bin/sh
# Au démarrage : mise à jour de la base, création du premier administrateur si besoin, puis lancement.
set -e
cd /app
MIGRATIONS_DIR=/app/db/migrations node tools/migrate.mjs
node tools/create-admin.mjs
exec node server.js
