#!/usr/bin/env bash
# Arrête tout ce que ./scripts/lancer.sh a démarré.
RACINE="$(cd "$(dirname "$0")/.." && pwd)"
RUN="$RACINE/.run"

trouve=0
for fichier in "$RUN"/*.pid; do
  [ -e "$fichier" ] || continue
  nom="$(basename "$fichier" .pid)"
  pid="$(cat "$fichier")"
  if kill -0 "$pid" 2>/dev/null; then
    pkill -TERM -P "$pid" 2>/dev/null   # les programmes lancés par npx
    kill "$pid" 2>/dev/null && echo "  ✓ $nom arrêté"
    trouve=1
  fi
  rm -f "$fichier"
done
[ "$trouve" = 1 ] || echo "Rien ne tournait."
