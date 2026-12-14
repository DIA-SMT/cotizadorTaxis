#!/usr/bin/env bash
# Carga (o cambia) la clave de OpenRouter sin que quede en el historial ni en pantalla.
#
#   En la VPS (como root):   bash /srv/taxi/actual/scripts/cargar-clave-ia.sh
#   Desde tu máquina:        ssh -t dia-vps bash /srv/taxi/actual/scripts/cargar-clave-ia.sh
#   En desarrollo local:     bash scripts/cargar-clave-ia.sh        (escribe .env.local)
#
# Opcional: pasar un modelo como primer argumento para fijar OPENROUTER_MODEL.
set -euo pipefail

PROD_ENV=/srv/taxi/compartido/.env
if [ -f "$PROD_ENV" ]; then
  ARCHIVO="$PROD_ENV"
  PRODUCCION=1
else
  ARCHIVO="$(cd "$(dirname "$0")/.." && pwd)/.env.local"
  PRODUCCION=0
  touch "$ARCHIVO"
fi

printf "Pegá la clave de OpenRouter (no se muestra): "
read -rs CLAVE
echo
CLAVE="$(printf "%s" "$CLAVE" | tr -d '[:space:]')"
if [ -z "$CLAVE" ]; then
  echo "No ingresaste ninguna clave. No se cambió nada." >&2
  exit 1
fi
case "$CLAVE" in
  sk-or-*) ;;
  *) echo "Aviso: las claves de OpenRouter suelen empezar con sk-or-. Sigo igual." >&2 ;;
esac

# Comprueba la clave contra OpenRouter antes de guardarla (va por stdin de curl: no aparece en la lista de procesos).
ESTADO=$(printf 'header = "Authorization: Bearer %s"\n' "$CLAVE" | curl -s -o /dev/null -w "%{http_code}" --max-time 15 -K - https://openrouter.ai/api/v1/key || echo 000)
case "$ESTADO" in
  200) echo "Clave válida." ;;
  401|403) echo "OpenRouter rechazó la clave (HTTP $ESTADO). No se guardó." >&2; exit 1 ;;
  *) echo "No se pudo comprobar la clave (HTTP $ESTADO). La guardo igual." >&2 ;;
esac

poner() { # poner VARIABLE valor  → reemplaza la línea si existe, si no la agrega
  local tmp
  tmp="$(mktemp "$ARCHIVO.XXXXXX")"
  grep -v "^$1=" "$ARCHIVO" > "$tmp" || true
  printf "%s=%s\n" "$1" "$2" >> "$tmp"
  if [ "$PRODUCCION" = 1 ]; then chown taxi:taxi "$tmp"; fi
  chmod 600 "$tmp"
  mv "$tmp" "$ARCHIVO"
}

poner OPENROUTER_API_KEY "$CLAVE"
if [ -n "${1:-}" ]; then poner OPENROUTER_MODEL "$1"; fi
unset CLAVE
echo "Guardada en $ARCHIVO"

if [ "$PRODUCCION" = 1 ]; then
  sudo -u taxi -H env PM2_HOME=/srv/taxi/.pm2 pm2 restart taxi --update-env >/dev/null
  sleep 3
  RESPUESTA=$(curl -s --max-time 30 -X POST http://127.0.0.1:3032/api/interpretar -H "Content-Type: application/json" -d '{"texto":"de la terminal al aeropuerto a las 11 de la noche"}' || true)
  echo "Prueba de la IA: $RESPUESTA"
  case "$RESPUESTA" in
    *'"via":"ia"'*) echo "Listo: la IA está respondiendo." ;;
    *) echo "La app reinició, pero la IA no respondió en la prueba. Revisá /srv/taxi/registros/error.log" >&2 ;;
  esac
else
  echo "Reiniciá el servidor de desarrollo (npm run dev) para que tome la clave."
fi
