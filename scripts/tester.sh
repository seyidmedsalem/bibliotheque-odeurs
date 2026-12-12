#!/usr/bin/env bash
# Vérifie que le projet est en bon état : tests du serveur + compilation de l'interface web.
set -euo pipefail
RACINE="$(cd "$(dirname "$0")/.." && pwd)"

echo "1/2 Tests du serveur…"
(cd "$RACINE/backend" && .venv/bin/python -m pytest -q)

echo "2/2 Vérification de l'interface web…"
(cd "$RACINE/web" && npx tsc --noEmit && echo "  ✓ aucune erreur")
