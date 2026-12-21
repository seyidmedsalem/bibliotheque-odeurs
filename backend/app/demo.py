"""Mode démo : un scénario de 2 minutes, toujours le même, pour une présentation sans surprise.

Air propre → Café → air propre → Fuite de gaz (alerte rouge) → air propre.
Les mesures passent par le même chemin que celles d'un vrai nez (Hub.handle_reading) :
l'interface web et l'app iPhone voient donc exactement ce qu'elles verraient avec le matériel.

Le petit modèle de capteurs ci-dessous est une copie simplifiée de simulator/simulate.py,
pour que la démo marche aussi dans Docker (où le dossier simulator/ n'est pas présent).
"""
import asyncio
import logging
import math
import random
import time
from typing import Optional

from .db import SessionLocal
from .models import Device

log = logging.getLogger(__name__)

DEMO_ID = "nez-demo"
DEMO_NAME = "Nez de démonstration"
DEMO_ROOM = "Salle de démo"
DEMO_LAT, DEMO_LON = 34.02410, -6.82290  # position d'exemple : Tour Hassan, Rabat

# (odeur simulée, durée en secondes, titre affiché, explication affichée)
SCENARIO = [
    ("Air ambiant", 20, "Air propre", "Le nez mesure l'air de la pièce et se calibre."),
    ("Café", 30, "Café", "Quelqu'un prépare un café : le nez doit le reconnaître."),
    ("Air ambiant", 20, "Retour au calme", "L'odeur se dissipe, les capteurs redescendent."),
    ("Fuite de gaz", 30, "Fuite de gaz !", "Le méthane monte : le nez doit déclencher une alerte rouge."),
    ("Air ambiant", 20, "On aère", "Tout redevient normal. Fin de la démonstration."),
]
TOTAL_S = sum(step[1] for step in SCENARIO)

_BASE = {"bme688_gas": 120000.0, "sgp41_voc": 100.0, "sgp41_nox": 1.0, "ens160_tvoc": 50.0,
         "mq3": 0.35, "mq4": 0.40, "mq135": 0.80}
_PROFILES = {
    "Café": {"bme688_gas": ("mul", 0.55), "sgp41_voc": ("add", 150), "sgp41_nox": ("add", 5),
             "ens160_tvoc": ("add", 300), "mq3": ("mul", 1.3), "mq135": ("mul", 1.6)},
    "Fuite de gaz": {"bme688_gas": ("mul", 0.85), "sgp41_voc": ("add", 30), "ens160_tvoc": ("add", 60),
                     "mq3": ("mul", 1.1), "mq4": ("mul", 7.0), "mq135": ("mul", 1.2)},
}


class _Nose:
    def __init__(self):
        self.rng = random.Random(2024)  # même graine : la démo se déroule toujours pareil
        self.odor, self.level, self.target, self.t = "Air ambiant", 0.0, 0.0, 0

    def expose(self, odor: str) -> None:
        self.odor, self.target = odor, (0.0 if odor == "Air ambiant" else 1.0)

    def read(self) -> dict:
        self.t += 1
        self.level += (self.target - self.level) / 4.0
        out = {}
        for key, base in _BASE.items():
            v = base
            effect = _PROFILES.get(self.odor, {}).get(key)
            if effect:
                v = v * (1 + (effect[1] - 1) * self.level) if effect[0] == "mul" else v + effect[1] * self.level
            v *= 1 + self.rng.gauss(0, 0.015)
            out[key] = round(v, 3) if key.startswith("mq") else round(v, 1)
        out["temp"] = round(22 + 0.3 * math.sin(self.t / 60) + self.rng.gauss(0, 0.05), 2)
        out["hum"] = round(45 + self.rng.gauss(0, 0.2), 2)
        return out


class DemoRunner:
    def __init__(self, hub):
        self.hub = hub
        self.task: Optional[asyncio.Task] = None
        self.step = 0
        self.elapsed = 0

    @property
    def running(self) -> bool:
        return self.task is not None and not self.task.done()

    def status(self) -> dict:
        steps = [{"odor": o, "duration": d, "title": t, "text": x} for o, d, t, x in SCENARIO]
        return {"running": self.running, "step": self.step, "elapsed": self.elapsed, "total": TOTAL_S,
                "device_id": DEMO_ID, "steps": steps}

    async def _broadcast(self) -> None:
        await self.hub.broadcast([{"type": "demo", "demo": self.status()}])

    def _prepare_device(self) -> None:
        with SessionLocal() as db:
            dev = db.get(Device, DEMO_ID)
            if dev is None:
                dev = Device(id=DEMO_ID, name=DEMO_NAME, state="online")
                db.add(dev)
            dev.room, dev.lat, dev.lon = DEMO_ROOM, DEMO_LAT, DEMO_LON
            db.commit()
        # Repart de zéro : nouvelle calibration, pas de délai d'attente entre deux alertes.
        self.hub.processor.states.pop(DEMO_ID, None)
        self.hub.processor.request_calibration(DEMO_ID)

    async def start(self) -> dict:
        await self.stop()
        await asyncio.to_thread(self._prepare_device)
        self.step, self.elapsed = 0, 0
        self.task = asyncio.create_task(self._run())
        await self._broadcast()
        return self.status()

    async def stop(self) -> dict:
        if self.running:
            self.task.cancel()
            try:
                await self.task
            except asyncio.CancelledError:
                pass
        return self.status()

    async def _run(self) -> None:
        nose = _Nose()
        try:
            for i, (odor, duration, _, _) in enumerate(SCENARIO):
                self.step = i
                nose.expose(odor)
                for _ in range(duration):
                    t0 = time.monotonic()
                    payload = {"device": DEMO_ID, "warming": False, "lat": DEMO_LAT, "lon": DEMO_LON, **nose.read()}
                    await self.hub.handle_reading(DEMO_ID, payload)
                    self.elapsed += 1
                    await self._broadcast()
                    await asyncio.sleep(max(0.0, 1.0 - (time.monotonic() - t0)))
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("Erreur pendant la démo")
        finally:
            self.task = None
            await self._broadcast()
