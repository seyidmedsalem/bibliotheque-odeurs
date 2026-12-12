"""« Pourquoi cette odeur ? » : explique chaque prédiction en mots simples (IA explicable).

L'idée : le modèle compare l'empreinte actuelle (écart de chaque capteur par rapport à l'air propre)
aux empreintes qu'il a apprises. On montre donc :
  1. les capteurs qui ont le plus bougé, avec leur valeur actuelle et la valeur apprise pour cette odeur ;
  2. à quel point l'empreinte actuelle ressemble à l'empreinte apprise (similarité cosinus) ;
  3. la 2ᵉ odeur la plus probable, et pourquoi le nez dit « inconnue » s'il n'est pas assez sûr.
"""
import math
from typing import Dict, List, Optional

from .features import CHANNEL_LABELS, GAS_CHANNELS

SIGNIFICANT = 0.05   # un capteur qui bouge de moins de 5 % est considéré comme stable
MAX_SIGNALS = 3


def _pct(v: float) -> str:
    return f"{'+' if v >= 0 else '−'}{abs(v) * 100:.0f} %"


def _similarity(a: Dict[str, float], b: Dict[str, float]) -> Optional[float]:
    """Ressemblance entre deux empreintes, de 0 (rien à voir) à 1 (identiques)."""
    xs = [a.get(ch, 0.0) for ch in GAS_CHANNELS]
    ys = [b.get(ch, 0.0) for ch in GAS_CHANNELS]
    na, nb = math.sqrt(sum(x * x for x in xs)), math.sqrt(sum(y * y for y in ys))
    if na < 1e-9 or nb < 1e-9:
        return None
    cos = sum(x * y for x, y in zip(xs, ys)) / (na * nb)
    return max(0.0, min(1.0, cos))


def explain(fingerprint: Dict[str, float], probabilities: List[dict], label: str, recognized: bool,
            confidence: float, threshold: float, learned: Dict[int, Dict[str, float]],
            is_air: Dict[int, bool]) -> dict:
    """Retourne {"summary", "signals", "similarity", "runner_up", "reason"} pour l'interface."""
    best = probabilities[0] if probabilities else None
    best_id = best["odor_id"] if best else None
    target = learned.get(best_id, {}) if best_id is not None else {}

    moved = sorted((ch for ch in GAS_CHANNELS if abs(fingerprint.get(ch, 0.0)) >= SIGNIFICANT),
                   key=lambda ch: -abs(fingerprint[ch]))[:MAX_SIGNALS]
    signals = []
    for ch in moved:
        now = fingerprint[ch]
        ref = target.get(ch)
        signals.append({
            "channel": ch, "label": CHANNEL_LABELS.get(ch, ch), "change": round(now, 4),
            "learned": round(ref, 4) if ref is not None else None,
            # même sens ET même ordre de grandeur (×3 au plus) que l'empreinte apprise
            # → ce capteur « vote » pour cette odeur
            "agrees": ref is not None and abs(ref) >= SIGNIFICANT and (ref > 0) == (now > 0)
                      and 1 / 3 <= now / ref <= 3,
        })

    similarity = _similarity(fingerprint, target) if target else None
    runner = probabilities[1] if len(probabilities) > 1 else None
    runner_up = {"label": runner["label"], "p": runner["p"]} if runner else None
    best_is_air = bool(best_id is not None and is_air.get(best_id))

    # Phrase principale
    if best is None:
        summary = "Le modèle n'est pas encore entraîné : il ne peut pas encore expliquer."
    elif best_is_air and not moved:
        biggest = max((abs(fingerprint.get(ch, 0.0)) for ch in GAS_CHANNELS), default=0.0)
        summary = f"Tous les capteurs restent proches de l'air propre (écart maximal {biggest * 100:.0f} %)."
    elif best_is_air and signals:
        top = signals[0]
        verb = "a monté" if top["change"] > 0 else "a baissé"
        summary = (f"Le capteur {top['label']} {verb} de {abs(top['change']) * 100:.0f} %, mais l'ensemble "
                   f"ressemble encore le plus à l'air propre : une odeur commence peut-être.")
    elif signals:
        top = signals[0]
        verb = "a monté" if top["change"] > 0 else "a baissé"
        summary = f"Surtout parce que le capteur {top['label']} {verb} de {abs(top['change']) * 100:.0f} %"
        if top["learned"] is not None and top["agrees"]:
            summary += f", comme dans l'empreinte apprise de « {best['label']} » ({_pct(top['learned'])})"
        summary += "."
    else:
        summary = "Les capteurs bougent peu : la décision repose sur de petites différences."

    # Pourquoi « inconnue » ?
    reason = None
    if best is not None and not recognized:
        reason = (f"Pas assez sûr : {confidence * 100:.0f} % pour « {best['label']} », il faut au moins "
                  f"{threshold * 100:.0f} %.")
        if runner_up:
            reason += f" Le nez hésite avec « {runner_up['label']} » ({runner_up['p'] * 100:.0f} %)."

    return {"summary": summary, "signals": signals,
            "similarity": round(similarity, 3) if similarity is not None else None,
            "runner_up": runner_up, "reason": reason}
