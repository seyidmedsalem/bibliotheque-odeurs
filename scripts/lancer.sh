#!/usr/bin/env bash
# Lance tout le projet sans Docker : serveur, interface web et 3 nez simulés.
#   ./scripts/lancer.sh          → tout lancer
#   ./scripts/arreter.sh         → tout arrêter
# Les journaux sont dans .run/ (un fichier par programme).
set -euo pipefail

RACINE="$(cd "$(dirname "$0")/.." && pwd)"
RUN="$RACINE/.run"
mkdir -p "$RUN"

if [ -f "$RUN/serveur.pid" ] && kill -0 "$(cat "$RUN/serveur.pid")" 2>/dev/null; then
  echo "Le projet tourne déjà. Lancez d'abord ./scripts/arreter.sh"
  exit 1
fi

# Démarre une commande en arrière-plan et garde son numéro de processus.
demarrer() {
  local nom="$1" dossier="$2"; shift 2
  (cd "$RACINE/$dossier" && exec "$@") >"$RUN/$nom.log" 2>&1 &
  echo $! >"$RUN/$nom.pid"
  echo "  ✓ $nom"
}

# Première fois : installe ce qui manque.
if [ ! -x "$RACINE/backend/.venv/bin/uvicorn" ]; then
  echo "Installation du serveur (première fois)…"
  (cd "$RACINE/backend" && python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt)
fi
if [ ! -d "$RACINE/web/node_modules" ]; then
  echo "Installation de l'interface web (première fois)…"
  (cd "$RACINE/web" && npm install --silent)
fi

echo "Démarrage :"
demarrer serveur backend env MQTT_ENABLED=false .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
demarrer web web npx vite --host --port 5174 --strictPort

# Attend que le serveur réponde avant de lancer les nez.
for _ in $(seq 1 30); do
  curl -s -m 2 localhost:8000/api/health >/dev/null && break
  sleep 1
done

PY="$RACINE/backend/.venv/bin/python"
demarrer nez-cuisine simulator "$PY" simulate.py live --device nez-cuisine --room Cuisine
demarrer nez-salon simulator "$PY" simulate.py live --device nez-salon --room Salon --seed 7
demarrer nez-frigo simulator "$PY" simulate.py live --device nez-frigo --room Frigo --seed 11 \
  --lat 34.02455 --lon -6.82400 --exclude "Café" "Pain brûlé" "Fuite de gaz" "Produit chimique"

IP="$(ipconfig getifaddr en0 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}' || true)"
echo
echo "C'est prêt :"
echo "  Interface web : http://localhost:5174"
[ -n "$IP" ] && echo "  Sur l'iPhone  : http://$IP:5174 (même Wi-Fi) · serveur de l'app : http://$IP:8000"
echo "  Compte        : admin@nez.local / admin1234"
echo "  Pour arrêter  : ./scripts/arreter.sh"
