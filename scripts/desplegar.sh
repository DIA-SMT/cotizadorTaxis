#!/usr/bin/env bash
# Despliega una versión nueva en la VPS de la Dirección (misma convención que /srv/mercado).
# Se corre EN EL SERVIDOR, como root:   bash /srv/taxi/actual/scripts/desplegar.sh [rama-o-commit]
# Estructura: /srv/taxi/{versiones,compartido,registros}, enlace /srv/taxi/actual, PM2 "taxi" en 127.0.0.1:3032.
set -euo pipefail

APP=/srv/taxi
REPO=https://github.com/DIA-SMT/cotizadorTaxis.git
REF="${1:-main}"
correr() { sudo -u taxi -H env PM2_HOME=$APP/.pm2 "$@"; }

tmp=$(correr mktemp -d "$APP/versiones/.nueva-XXXXXX")
correr git clone --quiet --depth 1 --branch "$REF" "$REPO" "$tmp"
sha=$(correr git -C "$tmp" rev-parse --short HEAD)
destino="$APP/versiones/$(date +%Y%m%d-%H%M%S)-$sha"
correr mv "$tmp" "$destino"
correr chmod 755 "$destino"

# .env y base de datos viven fuera de la versión: sobreviven a cada despliegue.
correr ln -s ../../compartido/.env "$destino/.env"
cd "$destino"
correr npm ci --no-audit --no-fund --silent
correr npm run build

correr ln -sfn "$destino" "$APP/actual"
if correr pm2 describe taxi >/dev/null 2>&1; then
  correr pm2 restart taxi --update-env
else
  correr pm2 start "$APP/ecosystem.config.js"
fi
correr pm2 save >/dev/null

# Conserva las 3 últimas versiones.
ls -1dt "$APP"/versiones/*/ | tail -n +4 | xargs -r rm -rf
echo "Desplegado $sha en $destino"
