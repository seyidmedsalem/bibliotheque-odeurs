"""Mode démo (scénario de 2 minutes) et résultats mesurés sur les vraies données."""
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request

from ..config import settings
from ..security import current_user

router = APIRouter(prefix="/api", tags=["Démo & résultats"], dependencies=[Depends(current_user)])


@router.get("/demo")
def demo_status(request: Request):
    return request.app.state.demo.status()


@router.post("/demo/start")
async def demo_start(request: Request):
    """Lance (ou relance) le scénario : air propre → café → fuite de gaz → air propre."""
    return await request.app.state.demo.start()


@router.post("/demo/stop")
async def demo_stop(request: Request):
    return await request.app.state.demo.stop()


@router.get("/predictions/latest")
def latest_predictions(request: Request):
    """Dernière odeur vue par chaque nez (utilisé par le widget iPhone et Siri)."""
    return request.app.state.hub.processor.last_predictions()


@router.get("/results")
def results():
    """Résultats de simulator/donnees_reelles.py evaluer (jeu de données UCI réel)."""
    path = Path(settings.results_path)
    if not path.is_file():
        raise HTTPException(404, "Pas encore de résultats : lancez « python donnees_reelles.py evaluer » dans simulator/.")
    return json.loads(path.read_text(encoding="utf-8"))
