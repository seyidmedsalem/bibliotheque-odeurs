"""Simulation avec de VRAIES mesures : jeu de données public UCI « Gas sensors for home activity monitoring ».

Source : Huerta et al. (2016), UCI Machine Learning Repository, jeu n° 362.
https://archive.ics.uci.edu/dataset/362/gas+sensors+for+home+activity+monitoring
100 enregistrements d'un vrai nez électronique (8 capteurs de gaz MOX + température + humidité,
environ 1 mesure par seconde) : 33 avec une BANANE, 36 avec du VIN, 31 avec l'air ambiant seul.

Correspondance avec le projet :
- banane      -> « Fruit trop mûr »
- vin         -> « Vin » (odeur créée si besoin)
- background  -> « Air ambiant » (ainsi que l'heure d'air propre avant chaque odeur)
- capteurs R1..R7 -> les 7 voies de gaz du projet ; R8 n'est pas utilisé.

Utilisation (le dossier donnees_uci/ doit contenir HT_Sensor_dataset.dat et HT_Sensor_metadata.dat) :
  python donnees_reelles.py evaluer           # précision honnête sur des enregistrements jamais vus
  python donnees_reelles.py apprendre         # apprend les vraies odeurs à l'application (via l'API)
  python donnees_reelles.py rejouer --classe banana --vitesse 20   # rejoue un vrai enregistrement en direct
"""
import argparse
import json
import random
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

ICI = Path(__file__).resolve().parent
DONNEES = ICI / "donnees_uci"
sys.path.insert(0, str(ICI.parent / "backend"))

from app.features import GAS_CHANNELS, channel_means, compute_features  # noqa: E402

CLASSES = {"banana": "Fruit trop mûr", "wine": "Vin", "background": "Air ambiant"}
WINDOW, STEP = 10, 5           # comme le serveur (fenêtre de 10 mesures, une toutes les 5)
DEBUT_ODEUR = 0.15             # heures après l'arrivée de l'odeur : les capteurs réels mettent ~9 min à réagir
MAX_FENETRES = 40              # par enregistrement, pour équilibrer les classes
GRAINE = 42


# ---------------------------------------------------------------- lecture des données
def lire():
    """Retourne {id: {"classe", "dt", "mesures": [(t_heures, {voie: valeur})]}}."""
    meta = {}
    with open(DONNEES / "HT_Sensor_metadata.dat") as f:
        next(f)
        for ligne in f:
            p = ligne.split()
            if len(p) >= 5:
                meta[int(p[0])] = {"classe": p[2], "dt": float(p[4]), "mesures": []}
    with open(DONNEES / "HT_Sensor_dataset.dat") as f:
        next(f)
        for ligne in f:
            p = ligne.split()
            if len(p) < 12:
                continue
            i, t = int(p[0]), float(p[1])
            r = [float(x) for x in p[2:12]]
            mesure = {ch: r[k] for k, ch in enumerate(GAS_CHANNELS)}   # R1..R7
            mesure["temp"], mesure["hum"] = r[8], r[9]
            if i in meta:
                meta[i]["mesures"].append((t, mesure))
    return meta


def separer(enr):
    """Répartit les enregistrements 70 % apprentissage / 30 % test, par classe (tirage fixe)."""
    rnd = random.Random(GRAINE)
    app, test = [], []
    for classe in CLASSES:
        ids = sorted(i for i, e in enr.items() if e["classe"] == classe)
        rnd.shuffle(ids)
        n = round(len(ids) * 0.7)
        app += ids[:n]
        test += ids[n:]
    return sorted(app), sorted(test)


def fenetres(mesures, t_min, t_max):
    """Fenêtres glissantes (10 mesures, pas de 5) sur la période [t_min, t_max]."""
    serie = [m for t, m in mesures if t_min <= t <= t_max]
    return [serie[i:i + WINDOW] for i in range(0, len(serie) - WINDOW + 1, STEP)][:MAX_FENETRES]


def echantillons(e):
    """Échantillons (caractéristiques, étiquette) d'un enregistrement, comme le serveur les calcule."""
    avant = [m for t, m in e["mesures"] if -0.02 <= t < 0][-WINDOW:]   # air propre juste avant l'odeur
    if len(avant) < WINDOW:
        return []
    reference = channel_means(avant)
    out = []
    for w in fenetres(e["mesures"], DEBUT_ODEUR, e["dt"]):
        out.append((compute_features(w, reference)[0], CLASSES[e["classe"]]))
    if e["classe"] != "background":   # l'heure avant l'odeur = de l'air ambiant réel
        for w in fenetres(e["mesures"], -0.5, -0.05)[:10]:
            out.append((compute_features(w, reference)[0], CLASSES["background"]))
    return out


# ---------------------------------------------------------------- 1. évaluation honnête
def evaluer(_args):
    from sklearn.metrics import accuracy_score, confusion_matrix
    from app.ml import _make_pipeline

    enr = lire()
    app_ids, test_ids = separer(enr)
    Xa, ya = zip(*[s for i in app_ids for s in echantillons(enr[i])])
    modele = _make_pipeline().fit(list(Xa), list(ya))

    vrai, pred, vrai_enr, pred_enr = [], [], [], []
    for i in test_ids:
        e = enr[i]
        ech = [s for s in echantillons(e) if s[1] == CLASSES[e["classe"]]]   # la période de l'odeur
        if not ech:
            continue
        p = list(modele.predict([x for x, _ in ech]))
        vrai += [y for _, y in ech]
        pred += p
        vrai_enr.append(CLASSES[e["classe"]])
        pred_enr.append(Counter(p).most_common(1)[0][0])   # vote sur tout l'enregistrement

    labels = list(CLASSES.values())
    rapport = {
        "source": "UCI « Gas sensors for home activity monitoring » (Huerta et al., 2016)",
        "enregistrements_apprentissage": len(app_ids),
        "enregistrements_test": len(test_ids),
        "fenetres_apprentissage": len(ya),
        "fenetres_test": len(vrai),
        "precision_par_fenetre": round(accuracy_score(vrai, pred), 4),
        "precision_par_enregistrement": round(accuracy_score(vrai_enr, pred_enr), 4),
        "classes": labels,
        "matrice_par_fenetre": confusion_matrix(vrai, pred, labels=labels).tolist(),
        "matrice_par_enregistrement": confusion_matrix(vrai_enr, pred_enr, labels=labels).tolist(),
    }
    (ICI / "resultats").mkdir(exist_ok=True)
    (ICI / "resultats" / "donnees_reelles.json").write_text(json.dumps(rapport, indent=2, ensure_ascii=False))
    print(json.dumps(rapport, indent=2, ensure_ascii=False))


# ---------------------------------------------------------------- outils API
class Api:
    def __init__(self, url, cle):
        self.url, self.cle, self.jeton = url.rstrip("/"), cle, None

    def appel(self, methode, chemin, corps=None, auth=True):
        req = urllib.request.Request(self.url + chemin, method=methode,
                                     data=json.dumps(corps).encode() if corps is not None else None)
        req.add_header("Content-Type", "application/json")
        if auth and self.jeton:
            req.add_header("Authorization", f"Bearer {self.jeton}")
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                brut = r.read()
                return json.loads(brut) if brut else None
        except urllib.error.HTTPError as e:
            sys.exit(f"Erreur API {e.code} sur {chemin} : {e.read().decode()}")
        except urllib.error.URLError as e:
            sys.exit(f"Serveur injoignable ({self.url}) : {e.reason}")

    def connexion(self, email, mdp):
        self.jeton = self.appel("POST", "/api/auth/login", {"email": email, "password": mdp}, auth=False)["access_token"]

    def envoyer(self, appareil, mesure):
        req = urllib.request.Request(f"{self.url}/api/ingest/{appareil}", method="POST",
                                     data=json.dumps({"device": appareil, "warming": False, **mesure}).encode())
        req.add_header("Content-Type", "application/json")
        req.add_header("X-Ingest-Key", self.cle)
        urllib.request.urlopen(req, timeout=20).read()


def preparer(api, args):
    odeurs = {o["name"]: o for o in api.appel("GET", "/api/odors")}
    if "Vin" not in odeurs:
        api.appel("POST", "/api/odors", {"name": "Vin", "icon": "🍷", "color": "#8E2C48", "alert_level": "none",
                                         "description": "Alcool, fermentation (vraies mesures UCI)."})
        odeurs = {o["name"]: o for o in api.appel("GET", "/api/odors")}
    return odeurs


def calibrer(api, appareil, e):
    """Envoie l'air propre juste avant l'odeur : il devient la référence de l'appareil."""
    api.envoyer(appareil, [m for t, m in e["mesures"] if t < 0][-1])   # crée l'appareil au besoin
    api.appel("POST", f"/api/devices/{appareil}/calibrate")
    for m in [m for t, m in e["mesures"] if -0.02 <= t < 0][-WINDOW:]:
        api.envoyer(appareil, m)


# ---------------------------------------------------------------- 2. apprentissage dans l'application
def apprendre(args):
    api = Api(args.api, args.cle)
    api.connexion(args.email, args.mot_de_passe)
    odeurs = preparer(api, args)
    enr = lire()
    app_ids, _ = separer(enr)
    rnd = random.Random(GRAINE)
    rnd.shuffle(app_ids)
    par_classe = Counter()
    for i in app_ids:
        e = enr[i]
        if par_classe[e["classe"]] >= args.par_classe:
            continue
        if len([1 for t, _ in e["mesures"] if -0.02 <= t < 0]) < WINDOW:
            continue   # pas assez d'air propre avant l'odeur pour calibrer
        par_classe[e["classe"]] += 1
        calibrer(api, args.appareil, e)
        session = api.appel("POST", "/api/training/sessions", {
            "device_id": args.appareil, "odor_id": odeurs[CLASSES[e["classe"]]]["id"],
            "windows": args.fenetres, "skip_windows": 2})
        envoyees = 0
        for t, m in e["mesures"]:
            if t < DEBUT_ODEUR:
                continue
            api.envoyer(args.appareil, m)
            envoyees += 1
            if envoyees % STEP == 0 and api.appel("GET", f"/api/training/sessions/{session['id']}")["status"] != "active":
                break
        print(f"  enregistrement {i:>3} ({e['classe']:<10}) -> {CLASSES[e['classe']]}")
    api.appel("PATCH", f"/api/devices/{args.appareil}", {"name": "Nez (vraies données UCI)", "room": "Banc d'essai UCI"})
    info = api.appel("POST", "/api/model/train")
    print(f"Modèle réentraîné : {info['meta']['n_samples']} échantillons, "
          f"précision (validation croisée) {info['meta']['accuracy'] * 100:.1f} %")


# ---------------------------------------------------------------- 3. rejouer en direct
def rejouer(args):
    api = Api(args.api, args.cle)
    api.connexion(args.email, args.mot_de_passe)
    enr = lire()
    _, test_ids = separer(enr)
    complet = [i for i in test_ids if len([1 for t, _ in enr[i]["mesures"] if -0.02 <= t < 0]) >= WINDOW]
    choix = [i for i in complet if enr[i]["classe"] == args.classe] or complet
    i = args.id if args.id is not None else random.choice(choix)
    e = enr[i]
    print(f"Rejoue l'enregistrement {i} ({e['classe']}, jamais vu pendant l'apprentissage) à ×{args.vitesse}")
    calibrer(api, args.appareil, e)
    attente = 1 / args.vitesse
    for t, m in e["mesures"]:
        if t < -0.02:
            continue
        if t > e["dt"] + 0.1:
            break
        api.envoyer(args.appareil, m)
        time.sleep(attente)
    print("Terminé.")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("mode", choices=["evaluer", "apprendre", "rejouer"])
    p.add_argument("--api", default="http://localhost:8000")
    p.add_argument("--cle", default="dev-ingest-key")
    p.add_argument("--email", default="admin@nez.local")
    p.add_argument("--mot-de-passe", default="admin1234")
    p.add_argument("--appareil", default="nez-uci")
    p.add_argument("--par-classe", type=int, default=12, help="enregistrements appris par odeur (apprendre)")
    p.add_argument("--fenetres", type=int, default=10, help="échantillons par enregistrement (apprendre)")
    p.add_argument("--classe", choices=list(CLASSES), default="banana", help="type d'enregistrement à rejouer")
    p.add_argument("--id", type=int, help="numéro d'enregistrement précis à rejouer")
    p.add_argument("--vitesse", type=float, default=20, help="mesures par seconde (rejouer) ; 1 = temps réel")
    args = p.parse_args()
    {"evaluer": evaluer, "apprendre": apprendre, "rejouer": rejouer}[args.mode](args)


if __name__ == "__main__":
    main()
