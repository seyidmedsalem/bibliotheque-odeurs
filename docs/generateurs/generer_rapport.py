# -*- coding: utf-8 -*-
"""Rapport de remise du projet (PDF) : objectif, difficultés, réalisé, non réalisé, lien GitHub."""
from pathlib import Path
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.fonts import addMapping
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, KeepTogether, ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

AUTEUR = "Seyid Cheikh"
GITHUB = "https://github.com/seyidmedsalem/bibliotheque-odeurs"
VIDEO = ""  # mettre ici le lien de la vidéo : une ligne sera ajoutée dans la partie 5
DOCS = Path(__file__).resolve().parent.parent
OUT = str(DOCS / "pdf" / "Rapport_Projet_IoT_Bibliotheque_Odeurs.pdf")

AV = "/System/Library/Fonts/Avenir Next.ttc"
for name, idx in [("Av", 7), ("AvB", 2), ("AvI", 4), ("AvBI", 3)]:
    pdfmetrics.registerFont(TTFont(name, AV, subfontIndex=idx))
addMapping("Av", 0, 0, "Av"); addMapping("Av", 1, 0, "AvB"); addMapping("Av", 0, 1, "AvI"); addMapping("Av", 1, 1, "AvBI")

INK, MUTED, ACCENT, LIGHT, LINE = [HexColor(c) for c in ("#1C1C1E", "#6E6E73", "#5856D6", "#F2F2F7", "#D1D1D6")]
body = ParagraphStyle("b", fontName="Av", fontSize=10.5, leading=15, textColor=INK, spaceAfter=6)
li = ParagraphStyle("li", parent=body, spaceAfter=3)
h1 = ParagraphStyle("h1", fontName="AvB", fontSize=22, leading=27, textColor=INK)
sub = ParagraphStyle("sub", parent=body, textColor=MUTED, spaceAfter=2)
sub2 = ParagraphStyle("sub2", parent=sub, fontSize=13, leading=18)
h2 = ParagraphStyle("h2", fontName="AvB", fontSize=14.5, leading=19, textColor=ACCENT, spaceBefore=12, spaceAfter=5, keepWithNext=1)
h3 = ParagraphStyle("h3", fontName="AvB", fontSize=11, leading=15, textColor=INK, spaceBefore=5, spaceAfter=3, keepWithNext=1)
cap = ParagraphStyle("cap", fontName="AvI", fontSize=8.5, leading=11, textColor=MUTED, alignment=TA_CENTER, spaceBefore=3, spaceAfter=8)
cell = ParagraphStyle("c", parent=body, fontSize=9.3, leading=12.6, spaceAfter=0)
cellb = ParagraphStyle("cb", parent=cell, fontName="AvB")
cellh = ParagraphStyle("ch", parent=cellb, textColor=white)
W = A4[0] - 40 * mm


def P(t):
    return Paragraph(t, body)


def bullets(items):
    return ListFlowable([ListItem(Paragraph(t, li), bulletColor=ACCENT) for t in items],
                        bulletType="bullet", start="•", leftIndent=13, bulletFontSize=11)


def table(rows, widths):
    data = [[Paragraph(v, cellh if i == 0 else (cellb if j == 0 else cell)) for j, v in enumerate(r)] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), ACCENT), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [white, LIGHT]),
        ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6)]))
    return t


def img(name, width):
    i = Image(str(DOCS / "images" / name))
    i.drawHeight, i.drawWidth = i.imageHeight * width / i.imageWidth, width
    return i


def figure(name, width, legend):
    return KeepTogether([Spacer(1, 4), img(name, width), Paragraph(legend, cap)])


def pair(a, b, legend):
    w = (W - 8 * mm) / 2
    t = Table([[img(a, w), img(b, w)]], colWidths=[W / 2, W / 2])
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    return KeepTogether([Spacer(1, 4), t, Paragraph(legend, cap)])


def footer(c, doc):
    c.saveState()
    c.setFont("Av", 8)
    c.setFillColor(MUTED)
    c.drawString(20 * mm, 11 * mm, f"La bibliothèque des odeurs · {AUTEUR}")
    c.drawRightString(A4[0] - 20 * mm, 11 * mm, f"page {doc.page}")
    c.restoreState()


s = [Paragraph("La bibliothèque des odeurs", h1),
     Paragraph("Un nez électronique connecté", sub2),
     Paragraph(f"Rapport de projet · Internet des Objets · Master IDLD 2026-2027<br/><b>{AUTEUR}</b> · Décembre 2026", sub)]

# ---------------------------------------------------------------- 1. Objectif
s += [Paragraph("1. L'objectif du projet", h2),
      P("Le projet consiste à construire un <b>nez électronique connecté</b> : un objet qui mesure l'air, reconnaît "
        "l'odeur présente et prévient en cas de danger, par exemple une fuite de gaz."),
      P("Un capteur de gaz seul réagit à beaucoup de gaz à la fois et ne distingue pas les odeurs. L'idée est donc de "
        "combiner <b>7 mesures de gaz</b>, plus la température et l'humidité. La réaction de l'ensemble forme une "
        "« empreinte olfactive », qu'un modèle d'intelligence artificielle apprend à reconnaître."),
      P("Le système doit pouvoir :"),
      bullets(["<b>apprendre</b> de nouvelles odeurs et les garder dans une bibliothèque ;",
               "<b>reconnaître</b> une odeur en temps réel, avec un pourcentage de confiance ;",
               "<b>alerter</b> en cas de danger (gaz, brûlé, produit chimique) ;",
               "<b>afficher</b> les résultats sur un site web et sur un iPhone, avec une carte des odeurs."]),
      figure("architecture.png", W * 0.94, "Figure 1 — Architecture prévue du projet")]

# ---------------------------------------------------------------- 2. Difficultés
s += [Paragraph("2. Les difficultés rencontrées", h2),
      table([["Difficulté", "Pourquoi c'était un problème", "Solution ou état"],
             ["Pas de matériel monté", "Sans capteurs branchés, impossible de recevoir des mesures.",
              "Un simulateur imite les capteurs : bruit, dérive, humidité, montée progressive de l'odeur."],
             ["Données simulées trop faciles", "Le modèle atteint environ 100 %, un score qui ne dit rien de la réalité.",
              "Test sur un jeu de données public (UCI) mesuré avec de vrais capteurs."],
             ["Banane et vin confondus", "Les deux dégagent de l'éthanol : 5 bananes sur 10 sont prises pour du vin.",
              "Non résolu. Il faudrait plus de données et des capteurs plus précis."],
             ["Capteurs sensibles à l'air ambiant", "La température, l'humidité et l'usure changent les valeurs brutes.",
              "Le système compare toujours à une référence d'air propre, ajustée peu à peu."],
             ["Réponses difficiles à comprendre", "« Café, 92 % » n'explique pas pourquoi.",
              "Ajout de « Pourquoi cette odeur ? », qui montre les capteurs responsables."],
             ["Limites du compte Apple gratuit",
              "Le partage de données habituel entre l'app et le widget est refusé, et l'app expire après 7 jours.",
              "Partage par le trousseau sécurisé (Keychain). La réinstallation reste nécessaire."],
             ["Mise à jour en arrière-plan", "iOS met l'app en pause environ 30 s après sa fermeture.",
              "Rafraîchissement du widget toutes les 15 min environ. Le vrai direct demande un compte payant."],
             ["Vraie Apple Watch", "Xcode n'a pas détecté la montre.",
              "Non résolu. L'app a été testée sur le simulateur."]],
            [38 * mm, 66 * mm, W - 104 * mm])]

# ---------------------------------------------------------------- 3. Réalisé
s += [Paragraph("3. Ce qui a été réalisé", h2),
      Paragraph("Le serveur et l'intelligence artificielle", h3),
      bullets(["Un serveur <b>Python (FastAPI)</b> reçoit les mesures, les enregistre et envoie les résultats en direct "
               "aux écrans (WebSocket).",
               "Toutes les 5 mesures, il calcule une empreinte de <b>23 nombres</b> ; un modèle <b>Random Forest</b> donne "
               "l'odeur. Sous 70 % de confiance, il répond « Odeur inconnue ».",
               "Une règle de sécurité indépendante de l'IA déclenche une alerte si le méthane est trop haut.",
               "L'accès est protégé par un compte. <b>5 tests automatiques</b> vérifient le serveur et passent tous."]),
      Paragraph("Le test sur de vraies mesures", h3),
      P("Le modèle a appris sur 70 enregistrements réels du jeu UCI « Gas sensors for home activity monitoring » "
        "(Huerta et al., 2016), puis il a été testé sur 30 autres, jamais vus."),
      table([["Odeur", "Bien reconnus", "Réussite"],
             ["Air ambiant", "8 sur 9", "89 %"], ["Vin", "9 sur 11", "82 %"],
             ["Banane (« Fruit trop mûr »)", "2 sur 10", "20 %"],
             ["Total", "19 sur 30", "<b>63 %</b> (au hasard : 33 %)"]], [60 * mm, 50 * mm, W - 110 * mm]),
      Spacer(1, 6),
      Paragraph("Le site web", h3),
      P("Le site <b>React / TypeScript</b> a 7 pages : direct, apprentissage, bibliothèque, carte satellite, alertes, "
        "résultats et appareils. Un <b>mode démo</b> de 2 minutes montre un café, puis une fuite de gaz."),
      pair("web_direct_pourquoi.jpg", "web_carte.jpg",
           "Figure 2 — Site web : fuite de gaz expliquée, et carte des odeurs (données simulées, positions d'exemple)"),
      Paragraph("L'application iPhone et Apple Watch", h3),
      bullets(["L'app <b>SwiftUI</b> reprend les fonctions du site. Elle est installée sur un vrai iPhone 14 Pro Max.",
               "La <b>Dynamic Island</b>, un <b>widget</b> et <b>Siri</b> donnent l'odeur sans ouvrir l'app (testés sur le "
               "simulateur d'iPhone).",
               "Une app <b>Apple Watch</b> montre l'odeur de chaque pièce et affiche une alerte rouge (testée sur le "
               "simulateur de montre)."]),
      pair("ios_widget_danger.png", "watch_cafe_danger.png",
           "Figure 3 — Alerte gaz sur l'iPhone, et app Apple Watch (simulateurs)")]

# ---------------------------------------------------------------- 4. Non réalisé
s += [Paragraph("4. Ce qui n'a pas été réalisé", h2),
      table([["Élément", "État actuel"],
             ["Montage du matériel", "Les capteurs et l'ESP32 n'ont pas été assemblés. Toutes les démonstrations utilisent "
              "le simulateur."],
             ["Programme de l'ESP32", "Le code C++ est écrit, mais il n'a jamais été exécuté sur une vraie carte."],
             ["Communication MQTT réelle", "Elle est codée des deux côtés, mais pas testée avec un broker. Le simulateur "
              "envoie ses mesures en HTTP."],
             ["Déploiement Docker", "La configuration (Mosquitto, PostgreSQL, serveur, site) est écrite, mais elle n'a pas "
              "été lancée. Les tests utilisent SQLite."],
             ["Apprentissage de nos propres odeurs", "Il demande le matériel : environ 30 à 50 échantillons par odeur."],
             ["Installation sur une vraie montre", "Bloquée par la détection de la montre dans Xcode."],
             ["Notifications app fermée", "Elles demandent un compte développeur Apple payant."],
             ["Mise en ligne sécurisée", "Le projet fonctionne sur le réseau local, sans HTTPS et avec un seul compte "
              "utilisateur."]],
            [56 * mm, W - 56 * mm]),
      Spacer(1, 6),
      P("La prochaine étape est le montage des capteurs, puis l'apprentissage de vraies odeurs. "
        "Ce système ne remplace pas un détecteur de gaz certifié.")]

# ---------------------------------------------------------------- 5. Liens
liens = [Paragraph("5. Le lien GitHub", h2),
         P(f"Code source et documentation :<br/><link href='{GITHUB}' color='#5856D6'><u>{GITHUB}</u></link>")]
if VIDEO:
    liens.append(P(f"Vidéo de démonstration :<br/><link href='{VIDEO}' color='#5856D6'><u>{VIDEO}</u></link>"))
liens.append(P("Pour lancer le projet sans matériel : <b>./scripts/lancer.sh</b>, puis ouvrir http://localhost:5174."))
s += [KeepTogether(liens)]

SimpleDocTemplate(OUT, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=20 * mm,
                  title="La bibliothèque des odeurs - Rapport de projet IoT", author=AUTEUR).build(
    s, onFirstPage=footer, onLaterPages=footer)
print("OK", OUT)
