# -*- coding: utf-8 -*-
"""Description du projet en 2 pages (PDF) : objectif, déroulement, outils."""
from pathlib import Path
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.fonts import addMapping
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle, KeepTogether

AUTEUR = "Seyid Cheikh"
# Le PDF est écrit dans docs/pdf/, quel que soit le dossier d'où on lance le script.
OUT = str(Path(__file__).resolve().parent.parent / "pdf" / "Description_Projet_Bibliotheque_Odeurs.pdf")

AV = "/System/Library/Fonts/Avenir Next.ttc"
for name, idx in [("Av", 7), ("AvB", 2), ("AvI", 4), ("AvBI", 3)]:
    pdfmetrics.registerFont(TTFont(name, AV, subfontIndex=idx))
addMapping("Av", 0, 0, "Av"); addMapping("Av", 1, 0, "AvB"); addMapping("Av", 0, 1, "AvI"); addMapping("Av", 1, 1, "AvBI")

INK, MUTED, ACCENT, LIGHT, LINE = HexColor("#1C1C1E"), HexColor("#6E6E73"), HexColor("#5856D6"), HexColor("#F2F2F7"), HexColor("#D1D1D6")
GREEN, ORANGE = HexColor("#248A3D"), HexColor("#C93400")

body = ParagraphStyle("b", fontName="Av", fontSize=9.6, leading=13.2, textColor=INK, spaceAfter=4)
small = ParagraphStyle("s", parent=body, fontSize=8.6, leading=11.4, spaceAfter=0)
h1 = ParagraphStyle("h1", fontName="AvB", fontSize=19, leading=23, textColor=INK)
sub = ParagraphStyle("sub", fontName="Av", fontSize=10, leading=14, textColor=MUTED)
h2 = ParagraphStyle("h2", fontName="AvB", fontSize=12, leading=15, textColor=ACCENT, spaceBefore=7, spaceAfter=4)
cell = ParagraphStyle("c", parent=small)
cellb = ParagraphStyle("cb", parent=small, fontName="AvB")
cellh = ParagraphStyle("ch", parent=small, fontName="AvB", textColor=white)


def table(rows, widths, head=ACCENT):
    data = [[Paragraph(str(v), cellh if i == 0 else (cellb if j == 0 else cell)) for j, v in enumerate(r)]
            for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), head),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, LIGHT]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
        ("LEFTPADDING", (0, 0), (-1, -1), 5), ("RIGHTPADDING", (0, 0), (-1, -1), 5),
    ]))
    return t


def architecture(width):
    """Schéma : capteurs -> ESP32 -> MQTT -> serveur -> base + applications."""
    h = 74
    d = Drawing(width, h)
    boxes = [("Capteurs de gaz", "COV, alcool, méthane…"), ("ESP32", "mesure 1 fois / s"),
             ("Mosquitto", "messages MQTT"), ("Serveur Python", "FastAPI + IA"),
             ("Apps", "iPhone · Web")]
    n, gap = len(boxes), 10
    bw = (width - gap * (n - 1)) / n
    for i, (t, s) in enumerate(boxes):
        x = i * (bw + gap)
        main = i == 3
        d.add(Rect(x, 30, bw, 38, rx=6, ry=6, fillColor=ACCENT if main else LIGHT, strokeColor=ACCENT if main else LINE, strokeWidth=0.8))
        d.add(String(x + bw / 2, 52, t, fontName="AvB", fontSize=8.6, fillColor=white if main else INK, textAnchor="middle"))
        d.add(String(x + bw / 2, 40, s, fontName="Av", fontSize=7, fillColor=white if main else MUTED, textAnchor="middle"))
        if i < n - 1:
            x2 = x + bw + gap
            d.add(Line(x + bw + 1, 49, x2 - 2, 49, strokeColor=MUTED, strokeWidth=0.9))
            d.add(Polygon([x2 - 1, 49, x2 - 5, 51.5, x2 - 5, 46.5], fillColor=MUTED, strokeColor=MUTED))
    # base de données sous le serveur
    sx = 3 * (bw + gap)
    d.add(Line(sx + bw / 2, 30, sx + bw / 2, 22, strokeColor=MUTED, strokeWidth=0.9))
    d.add(String(sx + bw / 2, 8, "PostgreSQL · TimescaleDB · PostGIS", fontName="Av", fontSize=7, fillColor=MUTED, textAnchor="middle"))
    d.add(String(0, 8, "Wi-Fi", fontName="AvI", fontSize=7, fillColor=MUTED))
    return d


def footer(c, doc):
    c.saveState()
    c.setFont("Av", 7.5)
    c.setFillColor(MUTED)
    c.drawString(18 * mm, 10 * mm, f"La bibliothèque des odeurs · {AUTEUR}")
    c.drawRightString(A4[0] - 18 * mm, 10 * mm, f"{doc.page} / 2")
    c.restoreState()


doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=15 * mm, bottomMargin=16 * mm,
                        title="La bibliothèque des odeurs - Description du projet", author=AUTEUR)
W = A4[0] - 36 * mm
s = []

s += [Paragraph("La bibliothèque des odeurs", h1),
      Paragraph(f"Un nez électronique connecté (projet IoT) · {AUTEUR} · Décembre 2026", sub),
      Spacer(1, 4)]

# ------------------------------------------------------------------ 1. Objectif
s += [Paragraph("1. Objectif du projet", h2),
      Paragraph("L'odorat est le sens le moins utilisé dans l'Internet des objets. L'objectif est de construire un "
                "<b>nez électronique</b> : plusieurs capteurs de gaz mesurent l'air en continu, et un modèle de "
                "<b>machine learning</b> apprend à reconnaître l'odeur à partir de la réaction de l'ensemble des capteurs "
                "(son « empreinte olfactive »). Chaque odeur reconnue est <b>datée et placée sur une carte</b>, ce qui "
                "crée une carte olfactive de la maison ou du quartier.", body),
      Paragraph("<b>Cas d'usage :</b> repérer un aliment qui se gâte (fruit trop mûr, viande), donner une alerte précoce "
                "en cas de fuite de gaz, détecter un plat qui brûle ou une poubelle à sortir, et comparer l'air de plusieurs "
                "lieux. Le système ne remplace pas un détecteur de gaz certifié : il apporte une alerte complémentaire.", body),
      Paragraph("<b>Le défi :</b> un capteur de gaz seul ne distingue pas les odeurs. Il faut combiner plusieurs capteurs, "
                "corriger l'effet de la température et de l'humidité, et suivre la dérive des capteurs dans le temps.", body)]

# ------------------------------------------------------------------ 2. Fonctionnement
s += [Paragraph("2. Fonctionnement", h2),
      architecture(W), Spacer(1, 4),
      Paragraph("L'ESP32 lit les capteurs chaque seconde et envoie les mesures par <b>MQTT</b>. Le serveur compare une "
                "fenêtre de 10 mesures à l'air propre de référence, calcule l'empreinte (écart, pente et pic de chaque "
                "capteur) et demande au modèle quelle odeur c'est. En dessous de 70 % de confiance, la réponse est "
                "« odeur inconnue ». Le résultat part en temps réel vers les applications ; une odeur dangereuse déclenche "
                "une alerte.", body)]

# ------------------------------------------------------------------ 3. Déroulement
s += [KeepTogether([
    Paragraph("3. Déroulement du projet", h2),
    table([["Étape", "Contenu", "État"],
           ["1. Étude et choix", "Choix des capteurs, de l'architecture et des outils ; présentation du projet",
            "<font color='#248A3D'><b>Terminé</b></font>"],
           ["2. Serveur et données", "API, base de données, temps réel (WebSocket), sécurité ; réception MQTT écrite, pas encore testée avec un broker",
            "<font color='#248A3D'><b>Terminé et testé</b></font>"],
           ["3. Machine learning", "Empreinte olfactive, apprentissage des odeurs, Random Forest, validation croisée",
            "<font color='#248A3D'><b>Terminé et testé</b></font>"],
           ["4. Simulateur", "Faux capteurs réalistes pour tester sans matériel (bruit, dérive, montée des odeurs)",
            "<font color='#248A3D'><b>Terminé</b></font>"],
           ["5. Applications", "App iPhone, app Apple Watch et site web : direct, apprentissage, bibliothèque, carte réelle, alertes",
            "<font color='#248A3D'><b>Terminé</b></font>"],
           ["6. Matériel", "Montage des capteurs sur l'ESP32, rodage, enregistrement de vraies odeurs",
            "<font color='#C93400'><b>Pas encore réalisé</b></font>"],
           ["7. Améliorations", "Modèle exécuté directement sur l'ESP32 (TinyML), notifications, hébergement en ligne",
            "À venir"]],
          [32 * mm, W - 32 * mm - 30 * mm, 30 * mm]),
])]

# ------------------------------------------------------------------ 4. Outils
s += [KeepTogether([
    Paragraph("4. Outils à utiliser", h2),
    table([["Domaine", "Outils", "Rôle"],
           ["Matériel", "ESP32-S3, Bosch BME688, Sensirion SGP41, MQ-3 / MQ-4 / MQ-135, ADS1115, ventilateur",
            "Mesurer l'air (gaz, température, humidité)"],
           ["Programme de l'ESP32", "C++ (Arduino), PlatformIO, VS Code", "Lire les capteurs, envoyer les mesures"],
           ["Communication", "Wi-Fi, MQTT (Mosquitto), JSON", "Transporter les mesures vers le serveur"],
           ["Serveur", "Python, FastAPI, SQLAlchemy, WebSocket, JWT", "API, traitement, temps réel, sécurité"],
           ["Base de données", "PostgreSQL, TimescaleDB, PostGIS (SQLite en test)", "Mesures, détections, carte"],
           ["Intelligence artificielle", "scikit-learn (Random Forest), NumPy", "Apprendre et reconnaître les odeurs"],
           ["App iPhone", "Swift, SwiftUI, Swift Charts, MapKit, Xcode", "Interface mobile, carte GPS réelle"],
           ["Site web", "React, TypeScript, Vite, Recharts, Leaflet", "Interface sur ordinateur et téléphone"],
           ["Déploiement et suivi", "Docker Compose, nginx, Git, GitHub, pytest", "Lancer, versionner et tester le projet"]],
          [34 * mm, 76 * mm, W - 110 * mm]),
])]

# ------------------------------------------------------------------ 5. Résultats
s += [Paragraph("5. Résultats actuels", h2),
      Paragraph("Le logiciel complet fonctionne avec le simulateur : 7 odeurs apprises (air ambiant, café, pain brûlé, "
                "poubelle, fruit trop mûr, fuite de gaz, produit chimique), reconnaissance en temps réel, carte satellite "
                "réelle, alertes, et tests automatiques qui passent. La précision mesurée sur les données simulées est très "
                "élevée, car les odeurs simulées sont nettes. Sur de vraies mesures publiques (jeu UCI, 3 odeurs), le modèle "
                "reconnaît 63 % des enregistrements jamais vus (33 % au hasard). La prochaine étape est le montage du matériel et l'apprentissage de vraies "
                "odeurs.", body)]

doc.build(s, onFirstPage=footer, onLaterPages=footer)
print("OK", OUT)
