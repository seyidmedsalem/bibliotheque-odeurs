# -*- coding: utf-8 -*-
"""Rapport de remise du projet (PDF) : objectif, difficultés, réalisé, non réalisé, conclusion, lien GitHub, sources."""
from pathlib import Path
from reportlab.lib.colors import HexColor, white
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.fonts import addMapping
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, KeepTogether, ListFlowable, ListItem, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

AUTEUR = "Seyid Cheikh"
GITHUB = "https://github.com/seyidmedsalem/bibliotheque-odeurs"
VIDEO = ""  # mettre ici le lien de la vidéo : une ligne sera ajoutée dans la partie 6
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


def table(rows, widths, insecable=False):
    data = [[Paragraph(v, cellh if i == 0 else (cellb if j == 0 else cell)) for j, v in enumerate(r)] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1, splitByRow=0 if insecable else 1)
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
s += [Paragraph("1. L’objectif du projet", h2),
      P("Si je prépare du café dans la cuisine, comment faire pour qu’un appareil reconnaisse l’odeur du café et m’indique sur mon téléphone dans quelle pièce il l’a détectée ? C’est la question que j’ai voulu étudier avec ce projet de nez électronique."),
      P("La difficulté, c’est qu’un même capteur réagit à plusieurs gaz. J’ai donc choisi de combiner sept mesures de gaz avec la température et l’humidité. Pour chaque odeur, je regarde comment les valeurs changent par rapport à celles de l’air ambiant."),
      P("C’est de là que vient le nom <b>« La bibliothèque des odeurs »</b>. Quand j’ajoute une odeur, je lui donne un nom et je lui associe plusieurs séries de mesures. Le modèle apprend ensuite à reconnaître les odeurs enregistrées."),
      Paragraph("Comment fonctionne le prototype ?",h3),
      P("J’ai prévu deux façons d’envoyer les mesures au serveur. Sur le schéma, on peut suivre le trajet depuis les capteurs à gauche ou depuis le simulateur à droite."),
      figure("architecture.png",W*.96,"Figure 1 — Les deux chemins possibles pour envoyer les mesures au serveur"),
      P("Pour la démonstration, j’ai utilisé le simulateur. Il envoie les mesures par HTTP et le serveur transmet les résultats au site et à l’application. Je peux ainsi suivre une odeur sur les deux écrans et vérifier qu’une alerte apparaît au bon moment."),
      P("Je n’ai pas encore assemblé la carte ESP32-S3 et les capteurs. La partie du schéma qui passe par MQTT reste donc à tester avec le matériel."),PageBreak()]

# ---------------------------------------------------------------- 2. Difficultés et réalisation
s += [Paragraph("2. Les difficultés rencontrées",h2),
      table([["Difficulté","Ce que j’ai constaté","Comment j’ai procédé"],
             ["Absence de matériel","Je n’avais pas de mesures à envoyer au serveur.","J’ai simulé le bruit, la dérive et l’arrivée progressive d’une odeur."],
             ["Simulation trop simple","Le modèle reconnaissait presque toutes les odeurs simulées.","J’ai refait le test avec des mesures réelles publiées par l’UCI [1]."],
             ["Banane et vin","Sur dix essais avec la banane, le modèle a répondu « vin » cinq fois.","Je n’ai pas pu déterminer la cause de cette confusion."],
             ["Variations de l’air","Les valeurs changent aussi avec la température et l’humidité.","Je compare les mesures à une référence d’air propre qui évolue peu à peu."],
             ["Lecture du résultat","Avec « Café, 92 % », je ne voyais pas quels signaux avaient changé.","J’ai ajouté la rubrique « Pourquoi cette odeur ? » sur la page du direct."],
             ["Partage avec le widget","Avec mon compte Apple gratuit, le partage prévu ne fonctionnait pas.","J’ai utilisé le trousseau iOS (Keychain) pour partager les données."],
             ["Arrière-plan","iOS peut suspendre l’application en arrière-plan sans délai fixe.","Le widget demande une mise à jour après 15 minutes. iOS décide du moment [2]."],
             ["Apple Watch","Xcode ne détectait pas la montre.","J’ai fait les essais sur le simulateur de montre."]],[38*mm,66*mm,W-104*mm]),
      Paragraph("3. Ce que j’ai réalisé",h2),Paragraph("Le serveur et la reconnaissance des odeurs",h3),
      P("J’ai utilisé FastAPI pour recevoir et enregistrer les mesures. Le serveur analyse les dix dernières mesures et refait le calcul toutes les cinq nouvelles mesures. Il en tire 23 valeurs que le modèle Random Forest utilise pour proposer une odeur."),
      P("En dessous de 70 % de confiance, le site affiche « Odeur inconnue ». Pour l’alerte au gaz, j’ai aussi prévu une règle indépendante du modèle qui vérifie si la tension du capteur MQ-4 dépasse un seuil. Les cinq tests automatiques du serveur passent."),
      Paragraph("Les résultats sur des mesures réelles",h3),
      P("Sur les 100 enregistrements de l’UCI [1], j’en ai réservé 70 à l’apprentissage. Seuls 65 ont fourni des données exploitables. J’ai gardé les 30 autres pour le test. Les capteurs utilisés par l’UCI sont différents de ceux que j’ai prévus pour le montage."),
      table([["Odeur","Réponses correctes","Taux de réussite"],["Air ambiant","8 sur 9","89 %"],["Vin","9 sur 11","82 %"],["Banane","2 sur 10","20 %"],["Total","19 sur 30","63 %"]],[60*mm,55*mm,W-115*mm],insecable=True),PageBreak()]
s += [Paragraph("Comment j’ai calculé les 63 %",h3),
      P("Pour chaque enregistrement, j’ai pris 40 petits groupes de mesures, appelés fenêtres. Le modèle donne une réponse par fenêtre et je retiens celle qui revient le plus souvent. Cela donne une seule réponse par enregistrement, donc 30 réponses au total."),
      P("Dans ce test, le modèle doit choisir entre l’air ambiant, le vin et la banane. En direct, il peut aussi répondre « Odeur inconnue ». Le score de 63 % concerne uniquement ce test. Il ne permet pas de savoir si le prototype détecterait une fuite de gaz."),
      Paragraph("Le site web",h3),
      P("Sur le site que j’ai développé avec React et TypeScript, la démo dure deux minutes. Je commence par l’air ambiant, puis je simule un café. Après un retour à l’air ambiant, je déclenche une fuite de gaz simulée. On voit l’alerte sur la première capture."),
      figure("web_direct_pourquoi.jpg",W*.78,"Figure 2 — L’alerte et le détail des mesures sur la page « Direct »"),
      figure("web_carte.jpg",W*.78,"Figure 3 — La carte des appareils avec des positions d’exemple et des mesures simulées"),PageBreak()]
s += [Paragraph("L’application iPhone et Apple Watch",h3),
      P("J’ai installé l’application SwiftUI sur un iPhone 14 Pro Max. Pour le widget, la Dynamic Island et Siri, j’ai fait les essais sur le simulateur d’iPhone."),
      P("Sur la montre, j’ai choisi de garder surtout le nom de la pièce et l’odeur détectée. En cas d’alerte, l’écran devient rouge. La capture de droite montre les deux affichages que j’ai testés sur le simulateur Apple Watch."),
      pair("ios_widget_danger.png","watch_cafe_danger.png","Figure 4 — Le widget de l’iPhone et les deux écrans de la montre sur simulateur"),
      Paragraph("4. Ce que je n’ai pas encore réalisé",h2),
      table([["Élément","Ce qu’il me reste à faire"],
             ["Montage des capteurs","Brancher les capteurs sur l’ESP32-S3 et vérifier les mesures de chacun dans l’air ambiant."],
             ["Programme de la carte","Exécuter sur la carte le programme C++ que j’ai préparé et comparer les valeurs lues aux valeurs reçues par le serveur."],
             ["Communication MQTT","Tester l’envoi des mesures de la carte au serveur avec Mosquitto. Pour le moment, le simulateur utilise HTTP."],
             ["Déploiement avec Docker","Lancer ensemble Mosquitto, PostgreSQL, le serveur et le site. Pour les tests locaux, j’ai utilisé SQLite."],
             ["Mes propres enregistrements","Recueillir plusieurs séries de mesures pour chaque odeur avec les capteurs du montage."],
             ["Apple Watch","Résoudre le problème de détection dans Xcode et refaire les essais sur la montre physique."],
             ["Alertes sur l’iPhone","Programmer les notifications envoyées par le serveur pour recevoir une alerte même quand l’application est fermée."],
             ["Accès à distance","Configurer HTTPS et la gestion des accès avant toute mise en ligne. Pour l’instant, j’utilise un seul compte sur le réseau local."]],[56*mm,W-56*mm]),PageBreak()]

# ---------------------------------------------------------------- 5. Conclusion
s += [Paragraph("5. Conclusion",h2),
      P("Avec le simulateur, je peux suivre une mesure depuis son arrivée sur le serveur jusqu’à l’affichage de l’alerte sur le téléphone. C’est ce que je montre dans la vidéo avec le café et la fuite de gaz simulée."),
      P("Pour juger la reconnaissance des odeurs, le résultat le plus parlant est celui de la banane. Sur dix enregistrements, le modèle a répondu cinq fois « vin », trois fois « air ambiant » et seulement deux fois « banane ». En regardant uniquement le score global de 63 %, je n’aurais pas vu cette difficulté."),
      P("Une fois le montage terminé, je voudrais reprendre l’exemple du café. Je commencerai par mesurer l’air de la cuisine avant de préparer le café, puis je laisserai les capteurs enregistrer pendant la préparation. Je répéterai l’essai plusieurs jours de suite."),
      P("Je garderai les mesures de certaines journées pour le test, sans les utiliser pendant l’apprentissage. Je pourrai alors vérifier si le modèle reconnaît encore le café un autre jour et combien de temps il met à le détecter."),
      P("<b>Le prototype ne remplace pas un détecteur de gaz certifié.</b>")]

# ---------------------------------------------------------------- 6. Liens
liens = [Paragraph("6. Le lien GitHub", h2),
         P(f"Le code et la documentation sont disponibles sur GitHub.<br/><link href='{GITHUB}' color='#5856D6'><u>{GITHUB}</u></link>")]
if VIDEO:
    liens.append(P(f"Vidéo de démonstration :<br/><link href='{VIDEO}' color='#5856D6'><u>{VIDEO}</u></link>"))
liens.append(P("Pour essayer la démo sans matériel, lancez <b>./scripts/lancer.sh</b>, puis ouvrez http://localhost:5174."))
s += [KeepTogether(liens)]

# ---------------------------------------------------------------- Sources
def source(n, texte, url, nom):
    return Paragraph(f"[{n}] {texte} <link href='{url}' color='#5856D6'><u>{nom}</u></link>", ref)


ref = ParagraphStyle("ref", parent=body, fontSize=9.3, leading=13, spaceAfter=3, leftIndent=16, firstLineIndent=-16)
s += [KeepTogether([
    Paragraph("Sources", h2),
    source(1, "Huerta, F. et Huerta, R. (2016). <i>Gas sensors for home activity monitoring</i>. UCI Machine Learning "
              "Repository. Licence CC BY 4.0.", "https://doi.org/10.24432/C5BS4F", "doi.org/10.24432/C5BS4F"),
    source(2, "Apple Developer. Documentation WidgetKit.",
           "https://developer.apple.com/documentation/widgetkit/keeping-a-widget-up-to-date", "Keeping a widget up to date")])]

SimpleDocTemplate(OUT, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=20 * mm,
                  title="La bibliothèque des odeurs - Rapport de projet IoT", author=AUTEUR).build(
    s, onFirstPage=footer, onLaterPages=footer)
print("OK", OUT)
