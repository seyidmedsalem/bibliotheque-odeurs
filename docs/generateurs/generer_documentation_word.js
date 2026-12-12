// Génère docs/Documentation_Bibliotheque_des_odeurs.docx (documentation complète du projet).
// Utilisation : node docs/generateurs/generer_documentation_word.js   (bibliothèque « docx » : npm install docx)
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType,
  BorderStyle, AlignmentType, HeadingLevel, LevelFormat, PageBreak, Footer, PageNumber, TabStopType,
} = require("docx");

const ICI = __dirname;
const IMAGES = path.join(ICI, "..", "images");
const SORTIE = path.join(ICI, "..", "Documentation_Bibliotheque_des_odeurs.docx");

const ACCENT = "4F46E5";
const GRIS = "5B5B66";
const FONT = "Calibri";
const MONO = "Consolas";
const LARGEUR = 9638; // A4 (11906) − 2 × 1134 de marges

// ---------- Petites fonctions d'écriture ----------

/** Transforme « du **gras** et du `code` » en morceaux de texte. */
function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: MONO, size: 19, color: "3730A3", ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

const body = [];
const P = (text, opts = {}) => body.push(new Paragraph({ children: runs(text, opts.run), spacing: { after: 120 }, ...opts.para }));
const H1 = (text) => body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(text)], pageBreakBefore: true }));
const H2 = (text) => body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] }));
const H3 = (text) => body.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(text)] }));
const UL = (items) => items.forEach((t) => body.push(new Paragraph({ numbering: { reference: "puces", level: 0 }, children: runs(t), spacing: { after: 60 } })));
let listeNum = 0;
const OL = (items) => {
  listeNum += 1;
  items.forEach((t) => body.push(new Paragraph({ numbering: { reference: "nums", level: 0, instance: listeNum }, children: runs(t), spacing: { after: 60 } })));
};

/** Encadré coloré (conseil, attention, à retenir). */
function NOTE(text, couleur = "EEF2FF", bord = ACCENT) {
  body.push(new Paragraph({
    children: runs(text),
    shading: { type: ShadingType.CLEAR, color: "auto", fill: couleur },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color: bord, space: 8 } },
    indent: { left: 160, right: 160 },
    spacing: { before: 120, after: 160 },
  }));
}

/** Bloc de code (une ligne = un paragraphe). */
function CODE(lines) {
  lines.forEach((l, i) => body.push(new Paragraph({
    children: [new TextRun({ text: l || " ", font: MONO, size: 18 })],
    shading: { type: ShadingType.CLEAR, color: "auto", fill: "F4F4F7" },
    spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 160 : 0 },
    indent: { left: 160 },
  })));
}

/** Tableau : en-têtes, lignes, largeurs relatives des colonnes. */
function TABLE(headers, rows, rel) {
  const total = rel.reduce((a, b) => a + b, 0);
  const widths = rel.map((r) => Math.floor((r / total) * LARGEUR));
  widths[widths.length - 1] += LARGEUR - widths.reduce((a, b) => a + b, 0);
  const bord = { style: BorderStyle.SINGLE, size: 4, color: "D4D4DC" };
  const borders = { top: bord, bottom: bord, left: bord, right: bord };
  const cell = (text, i, head, zebra) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    borders,
    shading: { type: ShadingType.CLEAR, color: "auto", fill: head ? ACCENT : zebra ? "F7F7FB" : "FFFFFF" },
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: runs(String(text), head ? { bold: true, color: "FFFFFF", size: 20 } : { size: 20 }) })],
  });
  body.push(new Table({
    width: { size: LARGEUR, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r, k) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false, k % 2 === 1)) })),
    ],
  }));
  body.push(new Paragraph({ children: [], spacing: { after: 120 } }));
}

/** Image centrée avec légende. largeurCm : largeur affichée. */
function IMG(fichier, largeurCm, legende) {
  const data = fs.readFileSync(path.join(IMAGES, fichier));
  const { w, h } = tailleImage(data);
  const px = largeurCm * 37.8;
  body.push(new Paragraph({
    alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
    children: [new ImageRun({ type: fichier.endsWith(".png") ? "png" : "jpg", data,
      transformation: { width: Math.round(px), height: Math.round((px * h) / w) } })],
  }));
  body.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
    children: [new TextRun({ text: legende, italics: true, size: 18, color: GRIS })] }));
}

function tailleImage(buf) {
  if (buf[0] === 0x89) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  let i = 2; // JPEG : chercher le bloc SOF
  while (i < buf.length) {
    const marker = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error("taille d'image inconnue");
}

// ---------- Couverture ----------

const couverture = [
  new Paragraph({ spacing: { before: 2600 }, children: [new TextRun({ text: "NEZ ÉLECTRONIQUE IoT", bold: true, color: ACCENT, size: 24, characterSpacing: 60 })] }),
  new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: "La bibliothèque", font: "Georgia", size: 80, bold: true })] }),
  new Paragraph({ children: [new TextRun({ text: "des odeurs", font: "Georgia", size: 80, bold: true, italics: true, color: ACCENT })] }),
  new Paragraph({ spacing: { before: 300 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 6 } },
    children: [new TextRun({ text: "Documentation complète du projet", size: 32, color: GRIS })] }),
  new Paragraph({ spacing: { before: 400 }, children: [new TextRun({ text: "Capteurs de gaz · ESP32 · MQTT · serveur Python · intelligence artificielle · site web · application iPhone", size: 22, color: GRIS })] }),
  new Paragraph({ spacing: { before: 2400 }, children: [new TextRun({ text: "Projet réalisé par ", size: 24 }), new TextRun({ text: "Seyid Cheikh", size: 24, bold: true })] }),
  new Paragraph({ children: [new TextRun({ text: "Décembre 2026", size: 22, color: GRIS })] }),
  new Paragraph({ children: [new TextRun({ text: "Code source : github.com/seyidmedsalem/bibliotheque-odeurs", size: 20, color: GRIS })] }),
];

// ---------- Contenu ----------

const CHAPITRES = [
  "Le projet en bref", "Tout ce qui a été réalisé", "Architecture générale", "Organisation des dossiers",
  "Le matériel et les capteurs", "Le programme de l'ESP32", "La communication MQTT", "Le serveur (backend Python)",
  "La base de données", "L'intelligence artificielle", "« Pourquoi cette odeur ? » : l'IA explicable",
  "Le test sur de vraies mesures", "Le simulateur, les nez simulés et le mode démo", "L'API et le temps réel",
  "Le site web", "L'application iPhone", "Déploiement avec Docker", "Sécurité et confidentialité", "Les tests",
  "Lancer le projet", "Dépannage", "Limites et améliorations", "Pour la présentation orale", "Glossaire",
];

body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("À propos de ce document")] }));
P("Ce document explique **tout le projet** « La bibliothèque des odeurs » : l'idée, le matériel, chaque logiciel, l'intelligence artificielle, les résultats sur de vraies mesures et toutes les fonctions ajoutées (mode démo, IA explicable, Dynamic Island, widget, Siri, Apple Watch…).");
P("Il est écrit avec des mots simples. Chaque chapitre peut se lire seul. Les mots techniques sont expliqués dans le **glossaire**, à la fin.");
NOTE("**En une phrase :** un nez électronique mesure l'air avec 7 capteurs de gaz, une intelligence artificielle reconnaît l'odeur (café, fuite de gaz, poubelle…), et le résultat s'affiche en direct sur un site web et sur une application iPhone, avec une alerte en cas de danger.");
H2("Sommaire");
CHAPITRES.forEach((c, i) => body.push(new Paragraph({
  spacing: { after: 40 },
  tabStops: [{ type: TabStopType.LEFT, position: 560 }],
  children: [new TextRun({ text: `${i + 1}.`, bold: true, color: ACCENT }), new TextRun({ text: `\t${c}` })],
})));

// 1
H1("1. Le projet en bref");
H2("L'idée");
P("L'odorat est le sens le moins utilisé dans l'Internet des objets. Ce projet construit un **nez électronique** : plusieurs capteurs de gaz mesurent l'air en continu. Chaque odeur fait réagir les capteurs d'une façon différente, ce qui forme une **empreinte olfactive**. Un modèle d'**intelligence artificielle** apprend à associer chaque empreinte à une odeur.");
P("On peut ainsi construire une **bibliothèque d'odeurs** : le nez apprend de nouvelles odeurs, les reconnaît ensuite tout seul, garde l'historique, les place sur une carte et prévient en cas de danger.");
H2("Ce que fait le système");
TABLE(["Fonction", "Exemple"], [
  ["Mesurer l'air", "1 mesure par seconde : 7 capteurs de gaz + température + humidité"],
  ["Apprendre une odeur", "« Je présente du café pendant 80 s » → 12 échantillons étiquetés « Café »"],
  ["Reconnaître une odeur", "« Fuite de gaz, 87 % de confiance »"],
  ["Expliquer sa réponse", "« Surtout parce que le capteur MQ-4 méthane a monté de 589 % »"],
  ["Archiver", "Chaque détection est datée, avec la pièce et la position"],
  ["Cartographier", "Carte olfactive réelle (satellite) de la maison ou du quartier"],
  ["Alerter", "Bandeau rouge, son et vibration, Dynamic Island et widget en rouge, Telegram"],
  ["Se montrer", "Mode démo de 2 minutes, page Résultats, widget, Siri"],
], [1, 2.4]);
H2("Les odeurs de départ");
TABLE(["Odeur", "Niveau d'alerte", "Ce qui la trahit"], [
  ["🌿 Air ambiant", "aucun", "Air propre de référence, indispensable au modèle"],
  ["☕ Café", "aucun", "Café moulu ou infusé"],
  ["🔥 Pain brûlé", "attention", "Fumée et COV"],
  ["🗑️ Poubelle", "information", "Déchets : ammoniac et soufre"],
  ["🍌 Fruit trop mûr", "information", "Fermentation : éthanol"],
  ["⚠️ Fuite de gaz", "danger", "Méthane (gaz naturel) : aérer et couper le gaz"],
  ["🧪 Produit chimique", "attention", "Solvants, peinture, produits ménagers"],
  ["🍷 Vin", "aucun", "Ajoutée avec les vraies mesures (chapitre 12)"],
], [1.2, 0.9, 2]);
H2("Les technologies");
TABLE(["Partie", "Technologie"], [
  ["Matériel", "ESP32-S3, Bosch BME688, Sensirion SGP41, ScioSense ENS160, MQ-3 / MQ-4 / MQ-135, ADS1115"],
  ["Programme de l'ESP32", "C++ (Arduino) avec PlatformIO"],
  ["Communication", "Wi-Fi + MQTT (broker Mosquitto), messages JSON"],
  ["Serveur", "Python, FastAPI, SQLAlchemy, WebSocket, jetons JWT"],
  ["Base de données", "PostgreSQL + TimescaleDB + PostGIS (SQLite pendant le développement)"],
  ["Intelligence artificielle", "scikit-learn (Random Forest), NumPy"],
  ["Application iPhone", "Swift, SwiftUI, Swift Charts, MapKit, ActivityKit, WidgetKit, App Intents, WatchConnectivity (Apple Watch)"],
  ["Site web", "React, TypeScript, Vite, Recharts, Leaflet"],
  ["Déploiement", "Docker Compose, nginx"],
], [1, 2.6]);

// 2
H1("2. Tout ce qui a été réalisé");
P("Le projet a été construit étape par étape. Ce tableau résume chaque étape et où la retrouver.");
TABLE(["#", "Étape", "Ce qui a été fait"], [
  ["1", "Idée et matériel", "Choix de 7 capteurs complémentaires, câblage avec un ESP32-S3 et un convertisseur ADS1115"],
  ["2", "Programme ESP32", "Lecture des capteurs chaque seconde, envoi MQTT, écran OLED, LED, buzzer, commandes à distance"],
  ["3", "Serveur", "FastAPI : réception des mesures, empreinte olfactive, IA, détections, alertes, API, WebSocket"],
  ["4", "Intelligence artificielle", "Random Forest, validation croisée, matrice de confusion, seuil de confiance de 70 %"],
  ["5", "Simulateur", "Faux nez électronique réaliste (bruit, dérive, humidité) pour tout tester sans matériel"],
  ["6", "Site web", "Pages Direct, Apprendre, Bibliothèque, Carte, Alertes, Appareils ; version téléphone"],
  ["7", "Application iPhone", "5 onglets en SwiftUI, installée sur un vrai iPhone 14 Pro Max"],
  ["8", "Carte réelle", "Carte satellite, placement des nez, lieux simulés, carte qui s'adapte à l'écran"],
  ["9", "Docker", "Tout le serveur se lance en une commande (broker, base, serveur, site)"],
  ["10", "Vraies mesures", "Test sur le jeu de données public UCI : 63 % de réussite (hasard : 33 %)"],
  ["11", "Nez du frigo", "Troisième nez simulé, dans le frigo, avec ses propres odeurs"],
  ["12", "Organisation", "Dossiers rangés, scripts lancer / arrêter / tester, documentation mise à jour"],
  ["13", "Page Résultats + mode démo", "Sur le site et sur l'iPhone : résultats honnêtes et scénario de 2 minutes"],
  ["14", "« Pourquoi cette odeur ? »", "Chaque réponse de l'IA est expliquée capteur par capteur (site + iPhone)"],
  ["15", "Dynamic Island", "L'odeur s'affiche en haut de l'iPhone et sur l'écran verrouillé, en rouge si danger"],
  ["16", "Widget", "Widget d'écran d'accueil (petit, moyen) et d'écran verrouillé"],
  ["17", "Siri", "« Dis Siri, qu'est-ce que ça sent avec Nez ? », « Y a-t-il un danger ? », « Lance la démo »"],
  ["18", "Documents", "Présentation PDF, description PDF de 2 pages, cette documentation Word, dépôt GitHub"],
  ["19", "Apple Watch", "App montre : odeur de chaque pièce, alerte danger qui vibre, bouton démo, complication du cadran"],
], [0.3, 1.3, 3]);

// 3
H1("3. Architecture générale");
IMG("architecture.png", 16.5, "Figure 1 — Les parties du projet et comment elles communiquent");
H2("Le trajet d'une mesure");
OL([
  "L'**ESP32** lit tous les capteurs, chaque seconde.",
  "Il envoie un message JSON sur le canal MQTT `nose/<appareil>/raw`.",
  "**Mosquitto** (le broker) transmet ce message au serveur.",
  "Le **serveur** enregistre la mesure, puis l'ajoute à une fenêtre de 10 mesures.",
  "Toutes les 5 mesures, il calcule l'**empreinte** de la fenêtre et demande à l'**IA** quelle odeur c'est.",
  "Il **explique** la réponse (« Pourquoi cette odeur ? »).",
  "Le résultat part vers le site web et l'iPhone par **WebSocket** (en direct), et vers l'ESP32 pour son écran et sa LED.",
  "Si l'odeur est nouvelle, une **détection** est enregistrée. Si elle est dangereuse, une **alerte** est créée.",
]);
NOTE("Sans matériel, le **simulateur** remplace l'ESP32 et envoie ses mesures au serveur par HTTP. Tout le reste fonctionne exactement pareil.");

// 4
H1("4. Organisation des dossiers");
TABLE(["Dossier", "Contenu"], [
  ["`firmware/`", "Programme de l'ESP32 (C++) : `src/main.cpp`, réglages dans `include/config.h`"],
  ["`backend/`", "Serveur Python : `app/` (code), `tests/` (tests automatiques), `requirements.txt`, `Dockerfile`"],
  ["`backend/app/`", "`main.py` (démarrage), `processing.py` (cœur), `features.py` (empreinte), `ml.py` (IA), `explain.py` (explication), `demo.py` (mode démo), `hub.py` (MQTT et temps réel), `routers/` (routes de l'API)"],
  ["`simulator/`", "`simulate.py` (faux nez), `donnees_reelles.py` (vraies mesures UCI), `resultats/` (résultats mesurés)"],
  ["`web/`", "Site React : `src/pages/` (pages), `src/components/` (éléments), `store.tsx` (état et temps réel)"],
  ["`ios/NezApp/`", "Application iPhone : `Core/` (données, réseau, état), `Views/` (écrans), `Intents/` (Siri)"],
  ["`ios/NezWidgets/`", "Extension iPhone : widget et Dynamic Island"],
  ["`ios/NezWatch/`", "App Apple Watch : pages par pièce, alerte danger, démo"],
  ["`ios/NezWatchWidgets/`", "Complication du cadran de la montre"],
  ["`ios/Shared/`", "Code partagé entre l'app, le widget, Siri et la montre"],
  ["`mosquitto/`", "Configuration du broker MQTT"],
  ["`scripts/`", "`lancer.sh`, `arreter.sh`, `tester.sh`"],
  ["`docs/`", "Documentation, `pdf/` (présentation, description), `generateurs/`, `images/`"],
  ["`docker-compose.yml`", "Lance tout le serveur avec Docker"],
], [1.1, 3]);

// 5
H1("5. Le matériel et les capteurs");
H2("Pourquoi plusieurs capteurs ?");
P("Un seul capteur de gaz réagit à beaucoup de gaz à la fois : il ne peut pas faire la différence entre le café et l'alcool. L'astuce d'un nez électronique est de combiner **plusieurs capteurs qui réagissent différemment**. C'est la **combinaison** de leurs réactions qui identifie l'odeur, comme les nombreux récepteurs de notre propre nez.");
H2("Les composants");
TABLE(["Composant", "Rôle", "Pourquoi ce choix"], [
  ["ESP32-S3", "Le cerveau : lit les capteurs, se connecte au Wi-Fi", "Wi-Fi intégré, puissant, peu cher"],
  ["Bosch BME688", "Gaz, température, humidité, pression", "Conçu par Bosch pour reconnaître des odeurs"],
  ["Sensirion SGP41", "Indice COV et indice NOx", "Très stable, se corrige avec l'humidité"],
  ["ScioSense ENS160", "COV totaux (COVT), eCO₂", "Plusieurs éléments sensibles"],
  ["MQ-3", "Alcool (éthanol)", "Fruit trop mûr, vin, fermentation"],
  ["MQ-4", "Méthane", "Fuite de gaz de ville"],
  ["MQ-135", "Ammoniac, fumée, CO₂", "Poubelle, air vicié"],
  ["ADS1115", "Convertit les tensions des MQ en nombres", "Plus précis que l'ESP32"],
  ["Ventilateur 5 V", "Aspire l'air régulièrement", "Mesures plus régulières"],
  ["OLED, LED, buzzer", "Affichage et alertes sur l'appareil", "Utile même sans téléphone"],
], [1, 1.6, 1.6]);
H2("Les mesures expliquées simplement");
P("Presque tous ces capteurs fonctionnent pareil : une petite couche de **métal oxydé chauffée**. Quand un gaz la touche, sa résistance électrique change, et le capteur transforme ce changement en chiffre.");
H3("COV — composés organiques volatils (SGP41)");
P("Les molécules qui s'évaporent facilement et donnent leur odeur à beaucoup de choses : café, parfum, alcool, fruits, peinture, produits ménagers. Le SGP41 donne un **indice de 0 à 500**. **100 = normal pour cette pièce** (il apprend l'air habituel des dernières 24 h). Au-dessus de 100, une odeur apparaît.");
H3("NOx — oxydes d'azote (SGP41)");
P("Les gaz qui sortent d'une **combustion** : gazinière, bougie, pain brûlé, fumée. Indice de 1 à 500, où **1 = normal, rien ne brûle**.");
H3("COVT — composés organiques volatils totaux (ENS160)");
P("La même famille que les COV, mais mesurée en **quantité**, en **ppb** (parties par milliard). 50 ppb = 50 molécules de COV pour un milliard de molécules d'air : c'est peu. Au-dessus d'environ 500 ppb, l'air commence à être chargé.");
H3("BME688 — gaz (Bosch)");
P("Donne une **résistance en ohms (Ω)**, par exemple 74 290 Ω. Attention, c'est **à l'envers** : plus il y a d'odeurs, plus la résistance **baisse**. Il réagit à presque toutes les odeurs. Il mesure aussi la température, l'humidité et la pression.");
H3("MQ-3 — alcool");
P("Fait pour l'**éthanol**, comme les éthylotests. Il réagit au vin, aux fruits trop mûrs (ils fermentent), au gel hydroalcoolique. Il donne une **tension en volts** : plus c'est haut, plus il y a d'alcool.");
H3("MQ-4 — méthane");
P("Fait pour le **méthane**, le gaz de la gazinière. C'est le capteur de **sécurité** : au-dessus de **2,5 V**, le serveur déclenche une alerte rouge, même si l'IA n'a rien reconnu.");
H3("MQ-135 — qualité de l'air");
P("Réagit à l'**ammoniac**, au **CO₂**, à la **fumée** et au **benzène**. Il repère la poubelle, la nourriture pourrie et les produits ménagers forts.");
H2("Et la température et l'humidité ?");
P("Elles servent surtout à **corriger les capteurs de gaz**. Les capteurs à métal chauffé réagissent aussi à la vapeur d'eau et à la chaleur : sans elles, le nez pourrait croire qu'il sent quelque chose alors que la pièce est seulement plus humide (douche, casserole d'eau…).");
UL([
  "La température et l'humidité moyennes sont données à l'IA avec les mesures de gaz : elle apprend à faire la différence entre « l'air est humide » et « il y a une odeur ».",
  "Le **calibrage** aide aussi : le nez mesure d'abord l'air propre, puis ne regarde que **l'écart** par rapport à cet air.",
  "Elles informent aussi sur le confort : 19–24 °C et 40–60 % d'humidité, c'est agréable ; au-delà de 70 %, risque de moisissure.",
]);
H2("Résumé des mesures");
TABLE(["Mesure", "Capteur", "Unité", "Quand il y a une odeur"], [
  ["Gaz (toutes odeurs)", "BME688", "Ω", "la valeur baisse"],
  ["COV", "SGP41", "indice 0–500", "monte au-dessus de 100"],
  ["NOx", "SGP41", "indice 1–500", "monte au-dessus de 1 (combustion)"],
  ["COVT", "ENS160", "ppb", "monte (chargé au-delà de ~500)"],
  ["Alcool", "MQ-3", "V", "monte"],
  ["Méthane", "MQ-4", "V", "monte (alerte au-delà de 2,5 V)"],
  ["Ammoniac, fumée", "MQ-135", "V", "monte"],
  ["Température, humidité", "BME688", "°C, %", "servent à corriger les autres"],
], [1.3, 0.8, 0.9, 1.6]);
H2("Câblage et précautions");
UL([
  "Tous les capteurs « intelligents » (BME688, SGP41, ENS160, ADS1115, écran) partagent le même **bus I2C** : 2 fils, SDA sur GPIO 8 et SCL sur GPIO 9.",
  "Les capteurs MQ sortent jusqu'à 5 V, mais l'ADS1115 n'accepte que 3,3 V : un **pont diviseur** (10 kΩ et 20 kΩ) divise la tension par 1,5, et le programme la remultiplie.",
  "Les MQ chauffent (environ 150 mA chacun) : il faut une **alimentation 5 V / 3 A**.",
  "La toute première fois, les MQ doivent **roder 24 à 48 h**, puis chauffer environ 3 minutes à chaque démarrage. Pendant ce temps, le serveur ignore les mesures.",
  "Une **chambre de mesure** fermée avec le ventilateur rend les mesures beaucoup plus fiables.",
]);

// 6
H1("6. Le programme de l'ESP32");
P("Fichier principal : `firmware/src/main.cpp`. Réglages (Wi-Fi, adresse du serveur, mot de passe MQTT) : `firmware/include/config.h`, copié depuis `config.example.h` et jamais publié.");
H2("Ce qu'il fait");
UL([
  "**Au démarrage** : allume le ventilateur, démarre chaque capteur présent, se connecte au Wi-Fi puis au broker MQTT.",
  "**En boucle** : se reconnecte si besoin, traite les messages reçus, et **chaque seconde** lit tous les capteurs et envoie la mesure.",
  "Le SGP41 transforme ses signaux en indices COV et NOx grâce à l'algorithme officiel de Sensirion, en tenant compte de la température et de l'humidité.",
  "La position vient d'un GPS s'il y en a un, sinon d'une position fixe, sinon elle se règle depuis l'app.",
]);
H2("Ce qu'il reçoit");
TABLE(["Message", "Réaction de l'appareil"], [
  ["Odeur reconnue", "Affiche l'odeur sur l'écran, colore la LED, 3 bips si danger"],
  ["`calibrate`", "« Calibrage », LED bleue"],
  ["`learn`", "« Apprendre » + nom de l'odeur, LED violette"],
  ["`learn_done`", "« Appris ! », LED verte, 2 bips"],
  ["`identify`", "Fait clignoter la LED pour reconnaître l'appareil"],
  ["`reboot`", "Redémarre"],
], [1, 3]);
P("**Dernière volonté (Last Will)** : à la connexion, l'ESP32 confie un message « hors ligne » au broker. S'il disparaît brutalement (coupure de courant), le broker publie ce message lui-même, et le serveur le sait tout de suite.");
NOTE("Le programme est complet, mais il n'a **pas encore été testé sur le vrai matériel**. Pour l'instant, les mesures viennent du simulateur et des vraies données UCI.", "FFF7ED", "F59E0B");

// 7
H1("7. La communication MQTT");
P("**MQTT** est le protocole standard de l'IoT. Les appareils ne se parlent pas directement : ils passent par un **broker** (ici Mosquitto). On **publie** des messages sur des **topics** (des canaux nommés) et on **s'abonne** aux topics qui nous intéressent.");
TABLE(["Topic", "Qui publie", "Qui écoute", "Contenu"], [
  ["`nose/<id>/raw`", "ESP32", "serveur", "Mesures, 1 par seconde"],
  ["`nose/<id>/status`", "ESP32 (+ broker)", "serveur", "En ligne / hors ligne"],
  ["`nose/<id>/cmd`", "serveur", "ESP32", "Commandes"],
  ["`nose/<id>/prediction`", "serveur", "ESP32", "Odeur reconnue"],
], [1.4, 1.1, 0.8, 1.5]);
P("Le `+` dans `nose/+/raw` est un joker : le serveur reçoit les mesures de **tous** les nez. Exemple de message envoyé par l'ESP32 :");
CODE(['{ "device": "nez-cuisine", "warming": false,', '  "bme688_gas": 48211, "sgp41_voc": 132, "sgp41_nox": 1, "ens160_tvoc": 48,', '  "mq3": 0.82, "mq4": 0.41, "mq135": 1.37, "temp": 22.4, "hum": 48.1 }']);
P("Sans broker, les mesures peuvent aussi arriver en HTTP (`POST /api/ingest/<id>` avec une clé secrète). C'est ce qu'utilise le simulateur.");

// 8
H1("8. Le serveur (backend Python)");
P("Le serveur est écrit avec **FastAPI**, un outil Python moderne qui crée aussi tout seul une documentation interactive de l'API (http://localhost:8000/docs).");
H2("Au démarrage");
OL([
  "Il crée les tables de la base de données.",
  "Il crée le compte administrateur et les 7 odeurs de départ.",
  "Il charge le modèle d'IA s'il existe déjà.",
  "Il démarre l'écoute MQTT et prépare le mode démo.",
]);
H2("Le cœur : ce qui arrive à chaque mesure (processing.py)");
OL([
  "Enregistrer l'appareil (créé automatiquement s'il est nouveau) et la mesure brute.",
  "Si le capteur chauffe encore : s'arrêter là.",
  "Ajouter la mesure à la fenêtre ; attendre 10 mesures, puis traiter toutes les 5 mesures.",
  "S'il n'y a pas encore de **référence d'air propre** : la fenêtre devient la référence (calibrage).",
  "Calculer l'**empreinte** de la fenêtre.",
  "Si un apprentissage est en cours : enregistrer un **échantillon** étiqueté.",
  "Vérifier les **règles de sécurité** (méthane trop haut, COV trop haut).",
  "Demander à l'**IA** quelle odeur c'est, puis l'**expliquer**.",
  "Si c'est de l'air propre : ajuster doucement la référence (les capteurs dérivent avec le temps).",
  "Si c'est une nouvelle odeur : créer une **détection** ; si elle est dangereuse : une **alerte**.",
]);
H2("Les réglages principaux");
TABLE(["Réglage", "Valeur", "Rôle"], [
  ["Taille de fenêtre", "10 mesures", "Nombre de mesures analysées ensemble"],
  ["Pas", "5 mesures", "Une prédiction toutes les 5 secondes"],
  ["Seuil de confiance", "70 %", "En dessous : « Odeur inconnue »"],
  ["Pause entre détections", "30 s", "Pas deux fois la même détection d'affilée"],
  ["Alerte méthane", "MQ-4 > 2,5 V", "Règle de sécurité indépendante de l'IA"],
  ["Alerte COV", "indice > 400", "Règle de sécurité"],
  ["Pause entre alertes", "5 min", "Une même règle ne sonne pas en boucle"],
], [1.2, 1, 2]);
H2("Le Hub (hub.py)");
P("Il relie le réseau au cœur du serveur : il écoute MQTT, fait tourner le traitement sans bloquer le serveur, envoie chaque événement à toutes les applications connectées (WebSocket) et, si c'est configuré, envoie les alertes sur **Telegram**.");

// 9
H1("9. La base de données");
TABLE(["Table", "Contenu"], [
  ["`users`", "Comptes (e-mail, mot de passe haché)"],
  ["`devices`", "Nez : nom, pièce, position, état, référence d'air propre"],
  ["`odors`", "Bibliothèque : nom, emoji, couleur, niveau d'alerte, description"],
  ["`measurements`", "Mesures brutes (date, appareil, valeurs)"],
  ["`training_sessions`", "Sessions d'apprentissage et leur progression"],
  ["`training_samples`", "Empreintes étiquetées (23 nombres par échantillon)"],
  ["`detections`", "Odeurs reconnues : date, nez, odeur, confiance, position, pièce"],
  ["`alerts`", "Alertes : niveau, titre, message, lue ou non"],
], [1.2, 3]);
UL([
  "**TimescaleDB** découpe la table des mesures par périodes de temps : avec 86 400 mesures par jour et par nez, les recherches restent rapides. Les mesures de plus de 90 jours sont supprimées.",
  "**PostGIS** ajoute la géographie : trouver toutes les détections dans un rayon de 500 m, par exemple.",
  "Pendant le développement, **SQLite** (un simple fichier) suffit : le code s'adapte tout seul.",
]);

// 10
H1("10. L'intelligence artificielle");
H2("Pourquoi ne pas utiliser les valeurs brutes ?");
P("Les valeurs brutes changent avec la température, l'humidité, l'usure du capteur, et d'un capteur à l'autre. Un modèle appris sur des valeurs brutes se tromperait le lendemain. On mesure donc **l'écart par rapport à l'air propre**, qui reste comparable dans le temps.");
H2("L'empreinte olfactive (features.py)");
P("Pour une fenêtre de 10 mesures et chacun des 7 capteurs de gaz, on calcule l'écart relatif `(valeur − référence) / référence`, puis trois nombres :");
UL([
  "**moyenne** : l'intensité de la réaction ;",
  "**pente** : l'odeur monte-t-elle ou descend-elle ?",
  "**pic** : la réaction la plus forte.",
]);
P("7 × 3 = 21 nombres, plus la température et l'humidité moyennes : un **vecteur de 23 nombres**. Les moyennes forment aussi l'**empreinte lisible**, affichée en radar dans les applications. Exemple : pour une fuite de gaz, c'est surtout le MQ-4 qui monte (environ +590 %).");
H2("Le modèle : une forêt aléatoire (Random Forest)");
UL([
  "Les 23 nombres sont d'abord mis à la même échelle.",
  "**200 arbres de décision** votent chacun pour une odeur ; la forêt donne la **probabilité** de chaque odeur.",
  "Ce modèle est solide, rapide et marche bien avec peu de données.",
  "Une odeur qui a moins d'échantillons n'est pas désavantagée (poids équilibrés).",
]);
H2("L'entraînement");
OL([
  "Il faut au moins **2 odeurs** (dont « Air ambiant ») avec au moins **3 échantillons** chacune.",
  "**Validation croisée** : on entraîne sur une partie des données et on teste sur l'autre, plusieurs fois. La précision affichée est donc mesurée sur des données **jamais vues**.",
  "**Matrice de confusion** : pour chaque odeur réelle, ce que le modèle a répondu. Une diagonale bien remplie = un bon modèle.",
  "**Importance des caractéristiques** : quels capteurs aident le plus.",
  "Le modèle final est entraîné sur toutes les données et sauvegardé.",
]);
H2("La reconnaissance");
UL([
  "La probabilité la plus haute est retenue.",
  "Si elle est **sous 70 %**, la réponse est « Odeur inconnue » : mieux vaut ne rien dire que se tromper.",
  "« Air ambiant » est indispensable : sans elle, l'air normal serait classé dans une autre odeur.",
]);
H2("Apprendre une nouvelle odeur");
OL([
  "Le nez se calibre seul sur environ 10 s d'air propre.",
  "Dans l'app, choisir l'odeur (ou en créer une), puis « Démarrer l'enregistrement ».",
  "Présenter l'odeur à environ 5 cm de la chambre de mesure.",
  "Les 2 premières fenêtres sont ignorées (le temps que l'odeur monte), puis chaque fenêtre devient un échantillon.",
  "Recommencer à différents moments (30 à 50 échantillons par odeur pour de vrais capteurs), puis « Entraîner le modèle ».",
]);
IMG("web_apprendre.jpg", 15.5, "Figure 2 — Page « Apprendre » du site : protocole, échantillons par odeur et matrice de confusion");
NOTE("Avec le simulateur, la précision est d'environ **100 %**, car les odeurs simulées sont très différentes. Sur de vraies mesures, elle est plus basse : c'est le chapitre 12.");

// 11
H1("11. « Pourquoi cette odeur ? » : l'IA explicable");
P("Une IA qui répond « Café, 92 % » sans dire pourquoi ressemble à une boîte noire. Le nez **explique maintenant chaque réponse** avec des mots simples. C'est ce qu'on appelle l'**IA explicable**.");
H2("Comment ça marche (backend/app/explain.py)");
OL([
  "Le serveur garde, pour chaque odeur, son **empreinte apprise** : la moyenne des empreintes de ses échantillons d'apprentissage.",
  "Il cherche les **3 capteurs qui ont le plus bougé** maintenant (plus de 5 % d'écart).",
  "Pour chacun, il compare la valeur actuelle à la valeur apprise. Un capteur **confirme** l'odeur (✓) s'il bouge dans le même sens et avec le même ordre de grandeur (au plus 3 fois plus ou moins).",
  "Il calcule la **ressemblance** entre l'empreinte actuelle et l'empreinte apprise (similarité cosinus, de 0 à 100 %).",
  "Il écrit une phrase, et si la réponse est « Odeur inconnue », il dit **pourquoi** : la confiance est sous 70 %, et avec quelle odeur il hésite.",
]);
H2("Exemples réels");
TABLE(["Situation", "Explication donnée par le nez"], [
  ["Fuite de gaz (87 %)", "« Surtout parce que le capteur MQ-4 méthane a monté de 589 %, comme dans l'empreinte apprise de « Fuite de gaz » (+591 %). » Ressemblance : 99 %"],
  ["Odeur inconnue", "« Pas assez sûr : 64 % pour « Vin », il faut au moins 70 %. Le nez hésite avec « Air ambiant » (30 %). »"],
  ["Air propre", "« Tous les capteurs restent proches de l'air propre (écart maximal 3 %). »"],
], [1, 3]);
IMG("web_direct_pourquoi.jpg", 15.5, "Figure 3 — Site web : odeur reconnue (Fuite de gaz, Danger) et carte « Pourquoi cette odeur ? »");
IMG("ios_pourquoi.png", 7.5, "Figure 4 — iPhone : section « Pourquoi cette odeur ? » (barre = maintenant, trait noir = valeur apprise)");

// 12
H1("12. Le test sur de vraies mesures");
H2("La question");
P("Le nez reconnaît-il des odeurs **mesurées par de vrais capteurs**, qu'il n'a **jamais vues** pendant son apprentissage ?");
H2("Les données");
P("Jeu de données public **UCI « Gas sensors for home activity monitoring »** (Huerta et al., 2016, licence CC BY 4.0) : 100 enregistrements d'un vrai nez électronique (8 capteurs de gaz, environ 1 mesure par seconde) avec une **banane**, du **vin** ou l'**air ambiant** seul. La banane devient « Fruit trop mûr », le vin « Vin ».");
UL([
  "Le nez apprend sur **70 enregistrements** (3 020 fenêtres).",
  "Il est testé sur **30 autres**, mis de côté dès le début (1 200 fenêtres).",
  "Les vrais capteurs mettent environ 9 minutes à réagir : les échantillons sont pris à partir de ce moment.",
]);
H2("Les résultats");
TABLE(["Mesure", "Résultat"], [
  ["Enregistrements bien reconnus", "**63 %** (19 sur 30)"],
  ["Fenêtres de 10 s bien reconnues", "**66 %**"],
  ["Au hasard (1 chance sur 3)", "33 %"],
  ["Air ambiant", "89 % (8 sur 9)"],
  ["Vin", "82 % (9 sur 11)"],
  ["Fruit trop mûr", "20 % (2 sur 10) : souvent pris pour du vin"],
], [2, 2]);
P("**Matrice de confusion par enregistrement** (ligne = odeur réelle, colonne = réponse du nez) :");
TABLE(["Réel ↓ / Réponse →", "Fruit trop mûr", "Vin", "Air ambiant"], [
  ["Fruit trop mûr", "**2**", "5", "3"],
  ["Vin", "0", "**9**", "2"],
  ["Air ambiant", "0", "1", "**8**"],
], [1.4, 1, 1, 1]);
H2("Ce que ça veut dire");
UL([
  "Le nez fait **1,9 fois mieux que le hasard** sur des mesures qu'il n'avait jamais vues.",
  "La banane est souvent prise pour du vin. C'est logique : une banane trop mûre **fermente** et dégage de l'**éthanol**, comme le vin.",
  "Un résultat honnête vaut mieux qu'un faux 100 % : la validation croisée sur des données simulées donne 100 %, mais ce test-ci montre la vraie difficulté.",
  "Pour faire mieux : plus d'enregistrements, les profils de chauffe du BME688, et des capteurs plus spécifiques à l'éthanol.",
]);
IMG("web_resultats.jpg", 15.5, "Figure 5 — Page « Résultats » du site : chiffres clés, réussite par odeur et matrice de confusion");
P("Pour refaire le test : `python donnees_reelles.py evaluer` dans `simulator/` (les fichiers UCI doivent être dans `simulator/donnees_uci/`). Le résultat est écrit dans `simulator/resultats/donnees_reelles.json`.");

// 13
H1("13. Le simulateur, les nez simulés et le mode démo");
H2("Le simulateur (simulator/simulate.py)");
P("Il remplace le matériel pour tout tester. Il imite un vrai nez :");
UL([
  "une **référence** d'air propre pour chaque capteur ;",
  "un **profil** par odeur (par exemple Fuite de gaz : MQ-4 × 7) ;",
  "une **montée progressive** de l'odeur, puis une descente ;",
  "du **bruit** (1,5 %), une **dérive lente** et un effet de l'humidité.",
]);
CODE(["python simulate.py train                 # apprend chaque odeur puis entraîne le modèle", "python simulate.py live                  # mesures continues, odeurs au hasard", "python simulate.py live --odor \"Café\"    # toujours la même odeur"]);
H2("Les trois nez simulés");
TABLE(["Nez", "Pièce", "Particularité"], [
  ["`nez-cuisine`", "Cuisine", "Toutes les odeurs"],
  ["`nez-salon`", "Salon", "Toutes les odeurs, autre tirage au hasard"],
  ["`nez-frigo`", "Frigo", "Sans café, pain brûlé, fuite de gaz ni produit chimique (impossibles dans un frigo)"],
], [1, 0.8, 2.6]);
P("Ils sont lancés automatiquement par `scripts/lancer.sh`. Un quatrième nez, « Nez (vraies données UCI) », sert à rejouer les vraies mesures.");
H2("Le mode démo (backend/app/demo.py)");
P("Un bouton **« Mode démo (2 min) »** sur le site et sur l'iPhone (ou Siri : « Lance la démo de Nez ») lance un scénario sur un « Nez de démonstration » :");
TABLE(["Étape", "Durée", "Ce qui se passe"], [
  ["1. Air propre", "20 s", "Le nez mesure l'air et se calibre"],
  ["2. Café", "30 s", "Le nez reconnaît le café (~93 %)"],
  ["3. Retour au calme", "20 s", "L'air redevient propre"],
  ["4. Fuite de gaz !", "30 s", "Le méthane monte : alerte rouge, son, vibration, Dynamic Island et widget en rouge"],
  ["5. On aère", "20 s", "Retour à la normale"],
], [1.2, 0.6, 3]);
P("Un panneau montre l'étape, le temps restant et une barre de progression. C'est la meilleure façon de montrer le projet en direct.");

// 14
H1("14. L'API et le temps réel");
P("Toutes les routes (sauf la connexion, l'état du serveur et l'envoi de mesures) demandent d'être connecté (jeton JWT). Documentation interactive : http://localhost:8000/docs.");
TABLE(["Méthode", "Route", "Rôle"], [
  ["POST", "`/api/auth/login`", "Connexion → jeton"],
  ["GET", "`/api/devices`", "Liste des nez"],
  ["PATCH", "`/api/devices/{id}`", "Nom, pièce, position"],
  ["GET", "`/api/devices/{id}/measurements`", "Historique des mesures"],
  ["POST", "`/api/devices/{id}/calibrate`", "Nouvelle référence d'air propre"],
  ["GET / POST", "`/api/odors`", "Bibliothèque / créer une odeur"],
  ["POST", "`/api/training/sessions`", "Démarrer un apprentissage"],
  ["GET / POST", "`/api/model`, `/api/model/train`", "État du modèle / entraîner"],
  ["GET", "`/api/detections`, `/api/detections/near`", "Détections, autour d'un point"],
  ["GET", "`/api/stats`", "Chiffres clés"],
  ["GET / POST", "`/api/alerts`, `/api/alerts/{id}/ack`", "Alertes / marquer comme lue"],
  ["GET", "`/api/predictions/latest`", "Dernière odeur de chaque nez (widget, Siri)"],
  ["GET / POST", "`/api/demo`, `/api/demo/start`, `/api/demo/stop`", "Mode démo"],
  ["GET", "`/api/results`", "Résultats sur les vraies mesures"],
  ["POST", "`/api/ingest/{id}`", "Envoyer une mesure en HTTP"],
  ["GET", "`/api/health`", "État du serveur"],
], [0.8, 2, 1.8]);
H2("Le WebSocket (temps réel)");
P("Le site et l'iPhone gardent **une connexion ouverte** (`/ws`) et reçoivent les événements au fil de l'eau :");
TABLE(["Événement", "Quand", "Contenu"], [
  ["`reading`", "Chaque mesure", "Valeurs des capteurs"],
  ["`prediction`", "Toutes les 5 mesures", "Odeur, confiance, probabilités, empreinte, **explication**"],
  ["`detection`", "Nouvelle odeur", "Détection complète"],
  ["`alert`", "Nouvelle alerte", "Alerte complète"],
  ["`training_progress`", "Pendant un apprentissage", "Progression"],
  ["`device`", "Nez en ligne / hors ligne", "Appareil"],
  ["`calibrated`", "Nouvelle référence", "Référence"],
  ["`demo`", "Chaque seconde de la démo", "Étape, temps écoulé"],
], [1.1, 1.2, 2]);

// 15
H1("15. Le site web");
P("Site en **React** (TypeScript), avec un style sobre inspiré d'Apple. Il s'adapte au téléphone : sur un petit écran, le menu devient une barre d'onglets en bas.");
TABLE(["Page", "Contenu"], [
  ["Direct", "Odeur reconnue, anneau de confiance, probabilités, « Pourquoi cette odeur ? », courbes, chiffres du jour"],
  ["Apprendre", "Protocole, enregistrement d'une odeur, état du modèle, matrice de confusion"],
  ["Bibliothèque", "Toutes les odeurs avec leur empreinte, création et modification"],
  ["Carte", "Carte satellite ou plan, détections regroupées par lieu, placement des nez"],
  ["Alertes", "Liste des alertes, marquer comme lues"],
  ["Résultats", "Test sur les vraies mesures UCI (chapitre 12)"],
  ["Appareils", "Nez connectés et état du serveur"],
], [0.9, 3]);
UL([
  "**Mode démo** : bouton dans le menu, panneau de progression, **3 bips** quand une alerte danger arrive.",
  "En développement, Vite redirige l'API vers le serveur ; en production, c'est nginx.",
  "Adresse en local : http://localhost:5174 (compte de test local : `admin@nez.local`).",
]);
IMG("web_carte.jpg", 15.5, "Figure 6 — Page « Carte » : carte satellite, détections par lieu et panneau du mode démo");

// 16
H1("16. L'application iPhone");
P("Application **SwiftUI** (iOS 17 et plus), installée et testée sur un vrai **iPhone 14 Pro Max**.");
H2("Les 5 onglets");
TABLE(["Onglet", "Contenu"], [
  ["Direct", "Odeur en cours, probabilités, « Pourquoi cette odeur ? », capteurs, courbes ; boutons Démo et Réglages"],
  ["Apprendre", "Enregistrer une odeur, entraîner, état du modèle, lien vers « Résultats sur de vraies mesures »"],
  ["Bibliothèque", "Fiches des odeurs, empreinte en radar"],
  ["Carte", "Carte Apple Plans (satellite, relief), bulles par lieu, placement des nez par GPS"],
  ["Alertes", "Alertes, avec vibration et son en cas de danger"],
], [0.9, 3]);
H2("La Dynamic Island");
P("Quand une odeur est reconnue, elle s'affiche **en haut de l'iPhone**, autour de la caméra, même sur l'écran d'accueil, et sur l'**écran verrouillé** (« activité en direct », ActivityKit).");
UL([
  "**Petit format** : l'emoji et le pourcentage (☕ 93 %).",
  "**Appui long** : nom de l'odeur, pièce, anneau de confiance, étape de la démo avec sa barre.",
  "**Danger** : ⚠️ et pourcentage en **rouge**, avec la consigne « Aérez et coupez l'arrivée de gaz ».",
  "On peut la couper dans Réglages → « Afficher dans la Dynamic Island ».",
]);
IMG("ios_dynamic_island.png", 11, "Figure 7 — Dynamic Island ouverte pendant la démo (Café, 93 %, étape « Café »)");
NOTE("**Limite honnête :** c'est l'app qui met à jour la Dynamic Island. Quand on quitte l'app, iOS la met en pause au bout d'environ 30 s et l'île reste sur la dernière odeur. Pour qu'elle bouge toute seule, il faudrait les notifications d'Apple (compte développeur payant).", "FFF7ED", "F59E0B");
H2("Le widget");
UL([
  "**Moyen** : l'odeur du nez suivi à gauche, les autres pièces à droite (les nez en ligne d'abord).",
  "**Petit** : l'odeur principale. **Écran verrouillé** : versions ronde, rectangulaire et en ligne.",
  "Il devient **rouge** en cas de danger.",
  "Il se met à jour à chaque changement d'odeur quand l'app est ouverte, sinon iOS le rafraîchit environ toutes les 15 minutes en interrogeant le serveur (`/api/predictions/latest`).",
]);
IMG("ios_widget_danger.png", 11, "Figure 8 — Widget moyen et Dynamic Island en rouge pendant la fuite de gaz de la démo");
H2("Siri");
TABLE(["Phrase", "Réponse"], [
  ["« Dis Siri, qu'est-ce que ça sent avec Nez ? »", "« Cuisine : je reconnais « Café », sûr à 92 %. » + une carte"],
  ["« Quelle odeur dans Frigo avec Nez ? »", "Siri connaît le nom des pièces"],
  ["« Y a-t-il un danger avec Nez ? »", "« Tout va bien : aucun danger sur vos 3 nez en ligne. »"],
  ["« Lance la démo de Nez »", "Ouvre l'app et démarre le scénario de 2 minutes"],
], [1.6, 2]);
P("Ces commandes (App Intents) marchent dès l'installation, sans compte payant. Elles apparaissent aussi dans la recherche de l'iPhone et dans l'app Raccourcis.");
IMG("ios_siri.png", 9, "Figure 9 — Réponse de « Quelle odeur ? »");
H2("L'Apple Watch");
P("Une app montre est livrée avec l'app iPhone : elle s'installe toute seule sur la montre jumelée.");
UL([
  "**Une page par nez** : emoji, nom de l'odeur, anneau de confiance, fond de la couleur de l'odeur. On passe d'une pièce à l'autre avec la couronne.",
  "**Alerte danger** : la montre vibre et affiche une fenêtre rouge « Aérez et coupez l'arrivée de gaz ». La surveillance continue quand l'écran s'assombrit (poignet baissé).",
  "**App fermée** : watchOS réveille l'app environ toutes les 15 minutes ; en cas de danger, elle envoie une notification.",
  "**Dernière page** : boutons « Lancer la démo » et « Actualiser ».",
  "**Complication** pour le cadran (ronde, en coin, rectangulaire, en ligne), rouge en cas de danger.",
  "**Connexion automatique** : l'iPhone donne à la montre l'adresse du serveur et le jeton (WatchConnectivity). Ensuite la montre interroge le serveur elle-même.",
]);
IMG("watch_cafe_danger.png", 11, "Figure 10 — Apple Watch pendant la démo : café reconnu, puis alerte « Fuite de gaz »");
NOTE("**Où on en est :** l'app montre a été testée sur le simulateur Apple Watch (pages, démo, alerte rouge). L'installation sur une vraie montre demande que Xcode voie la montre et que son mode développeur soit activé.", "FFF7ED", "F59E0B");
H2("Comment l'app, le widget, Siri et la montre partagent les données");
P("Le widget et Siri ont besoin de l'adresse du serveur et du jeton de connexion. Ils les lisent dans un **trousseau partagé** (Keychain). La solution habituelle (« App Groups ») est refusée avec un compte Apple gratuit ; le trousseau partagé, lui, est autorisé.");
H2("Installer l'app sur un iPhone");
OL([
  "Ouvrir `ios/NezApp.xcodeproj` dans Xcode, choisir son équipe (un compte Apple gratuit suffit).",
  "Brancher l'iPhone, le choisir comme destination, puis lancer (▶).",
  "Sur l'iPhone : activer le **Mode développeur**, puis faire confiance au compte (Réglages → Général → VPN et gestion de l'appareil).",
  "Le téléphone doit être sur le **même Wi-Fi** que le Mac. L'adresse du serveur est celle du Mac (par exemple http://192.168.x.x:8000), jamais `localhost`.",
  "Avec un compte gratuit, l'app doit être réinstallée tous les 7 jours.",
]);

// 17
H1("17. Déploiement avec Docker");
CODE(["cp .env.example .env        # puis changer les mots de passe", "docker compose up -d --build"]);
TABLE(["Service", "Port", "Rôle"], [
  ["`mosquitto`", "1883", "Broker MQTT avec mot de passe"],
  ["`db`", "5432", "PostgreSQL + TimescaleDB + PostGIS"],
  ["`backend`", "8000", "API, IA, MQTT, WebSocket, démo, résultats"],
  ["`web`", "8080", "Site web servi par nginx"],
], [1, 0.6, 3]);
P("Les données sont gardées dans des **volumes** Docker et survivent aux redémarrages. Le serveur peut tourner sur l'ordinateur, sur un **Raspberry Pi** à la maison, ou sur un petit serveur en ligne (avec HTTPS).");

// 18
H1("18. Sécurité et confidentialité");
TABLE(["Risque", "Protection"], [
  ["Accès à l'API", "Jeton JWT obligatoire (valable 7 jours)"],
  ["Mots de passe volés", "Hachés avec bcrypt : le mot de passe lui-même n'est jamais stocké"],
  ["Faux appareil", "MQTT avec mot de passe, clé secrète pour l'envoi HTTP"],
  ["Secrets publiés", "`.env`, `config.h`, la base et le modèle ne sont jamais envoyés sur GitHub"],
  ["Identifiants Apple", "L'identifiant d'équipe Apple n'est écrit nulle part dans le projet : il est donné seulement au moment de compiler"],
  ["Écoute du réseau", "Utiliser TLS (HTTPS, MQTT sur 8883) en production"],
  ["Localisation", "Gardée uniquement sur votre serveur"],
], [1.1, 3]);
NOTE("⚠️ **Ce système ne remplace pas un détecteur de gaz ou de monoxyde de carbone certifié.** Il donne une alerte en plus, en complément.", "FEF2F2", "DC2626");
P("Avant une mise en ligne : changer tous les mots de passe et secrets (`JWT_SECRET`, `ADMIN_PASSWORD`, `MQTT_PASSWORD`, `INGEST_KEY`, `DB_PASSWORD`) et activer HTTPS.");

// 19
H1("19. Les tests");
P("Une seule commande lance tous les tests : `./scripts/tester.sh`. Elle vérifie le serveur (5 tests) puis le code du site web (aucune erreur TypeScript).");
TABLE(["Test", "Ce qu'il vérifie"], [
  ["Sécurité", "Refus sans jeton, avec un mauvais mot de passe ou une mauvaise clé"],
  ["Parcours complet", "Calibrage → apprentissage de 4 odeurs → entraînement (> 80 %) → fuite de gaz → détection → alerte → statistiques → carte"],
  ["Bibliothèque", "Créer, refuser un doublon, modifier, supprimer, protéger « Air ambiant »"],
  ["Résultats et démo", "Page Résultats, démarrage et arrêt de la démo, dernière odeur de chaque nez"],
  ["Explication", "Le bon capteur est cité (MQ-4 +600 %), la ressemblance est juste, la raison d'une odeur inconnue est donnée"],
], [1, 3]);
P("En plus, chaque nouvelle fonction a été testée à la main : dans le navigateur pour le site, dans le simulateur iPhone, puis sur le vrai iPhone.");

// 20
H1("20. Lancer le projet");
H2("En une commande (sans matériel)");
CODE(["./scripts/lancer.sh     # serveur + site web + 3 nez simulés", "./scripts/arreter.sh    # tout arrêter", "./scripts/tester.sh     # lancer les tests"]);
UL([
  "Le premier lancement installe tout seul ce qu'il faut (Python, Node).",
  "Site web : http://localhost:5174 · API : http://localhost:8000/docs.",
  "Un deuxième lancement est refusé s'il tourne déjà ; les journaux sont dans `.run/`.",
]);
H2("Avec le vrai matériel");
OL([
  "Câbler les capteurs (chapitre 5), laisser roder les MQ 24 à 48 h.",
  "Lancer le serveur avec Docker (chapitre 17).",
  "Remplir `firmware/include/config.h` (Wi-Fi, adresse du serveur, mot de passe MQTT), puis téléverser avec PlatformIO.",
  "Dans l'app : placer le nez sur la carte, enregistrer « Air ambiant » puis chaque odeur, et entraîner le modèle.",
]);

// 21
H1("21. Dépannage");
TABLE(["Problème", "Solution"], [
  ["« Serveur injoignable » sur l'iPhone", "Utiliser l'IP du Mac (pas localhost), même Wi-Fi, autoriser le réseau local"],
  ["L'app iPhone ne s'ouvre pas", "Faire confiance au compte développeur ; réinstaller après 7 jours (compte gratuit)"],
  ["Widget « hors ligne »", "Le serveur est arrêté ou le téléphone n'est pas sur le même Wi-Fi ; ouvrir l'app une fois"],
  ["Siri ne comprend pas", "Attendre quelques minutes après l'installation, dire bien « avec Nez »"],
  ["Aucun appareil", "Le serveur tourne-t-il ? Le simulateur ou l'ESP32 envoie-t-il des mesures ?"],
  ["Tout est « Odeur inconnue »", "Plus d'échantillons, recalibrer à l'air propre, réentraîner"],
  ["Entraînement refusé", "Il faut 2 odeurs (dont Air ambiant) avec au moins 3 échantillons chacune"],
  ["Valeurs MQ incohérentes", "Rodage pas terminé, pont diviseur mal câblé, alimentation trop faible"],
  ["Ma position sur la carte web", "Impossible en http sur une adresse IP : cliquer sur la carte pour placer le nez"],
], [1.3, 3]);

// 22
H1("22. Limites et améliorations");
H2("Limites actuelles");
UL([
  "Le programme de l'ESP32 n'a pas encore été testé sur le vrai matériel.",
  "Sur de vraies mesures, la précision est de 63 % : bien mieux que le hasard, mais encore perfectible.",
  "La Dynamic Island et le suivi GPS ne se mettent à jour que quand l'app est ouverte (ou peu après).",
  "Avec un compte Apple gratuit, l'app doit être réinstallée tous les 7 jours.",
  "Un seul compte utilisateur (l'administrateur).",
]);
H2("Améliorations possibles");
UL([
  "**TinyML** : faire tourner l'IA directement sur l'ESP32, sans serveur.",
  "**Profils de chauffe du BME688** : une empreinte beaucoup plus riche.",
  "**Notifications push** (compte développeur payant) : Dynamic Island et alertes même app fermée.",
  "**Plusieurs utilisateurs**, cartes olfactives partagées (quartier, école).",
  "**Réentraînement automatique** et détection de la dérive des capteurs.",
  "**HTTPS et MQTT chiffré** pour un déploiement sur Internet.",
]);

// 23
H1("23. Pour la présentation orale");
H2("Ce qu'il faut montrer (5 minutes)");
OL([
  "L'idée : un nez électronique qui apprend et reconnaît les odeurs (chapitre 1).",
  "L'architecture en une image (figure 1).",
  "Le **mode démo** en direct : café reconnu, puis fuite de gaz → alerte rouge, son, vibration.",
  "Pendant la fuite de gaz : revenir à l'écran d'accueil pour montrer la **Dynamic Island** et le **widget** en rouge.",
  "« **Pourquoi cette odeur ?** » : l'IA explique sa réponse (MQ-4 +589 %).",
  "La page **Résultats** : 63 % sur de vraies mesures, honnête, avec la confusion banane / vin expliquée.",
  "Bonus : « Dis Siri, y a-t-il un danger avec Nez ? »",
]);
H2("Questions possibles et réponses");
TABLE(["Question", "Réponse courte"], [
  ["Pourquoi 7 capteurs ?", "Un capteur seul réagit à trop de gaz ; c'est la combinaison qui reconnaît l'odeur"],
  ["Pourquoi une Random Forest ?", "Robuste, rapide, marche bien avec peu de données, donne des probabilités"],
  ["Comment savoir si l'IA est fiable ?", "Validation croisée et test sur 30 vrais enregistrements jamais vus : 63 % (hasard 33 %)"],
  ["Pourquoi la banane est mal reconnue ?", "Elle fermente et dégage de l'éthanol, comme le vin"],
  ["À quoi servent température et humidité ?", "À corriger les capteurs de gaz, qui réagissent aussi à la vapeur d'eau et à la chaleur"],
  ["Et si l'IA se trompe sur une fuite de gaz ?", "Une règle de sécurité indépendante (MQ-4 > 2,5 V) déclenche l'alerte quand même"],
  ["Pourquoi MQTT ?", "Léger, standard en IoT, le broker gère les déconnexions (Last Will)"],
], [1.4, 2.6]);

// 24
H1("24. Glossaire");
TABLE(["Mot", "Définition"], [
  ["API REST", "Façon de parler au serveur avec des adresses web (GET, POST…)"],
  ["Broker", "Serveur MQTT qui distribue les messages (Mosquitto)"],
  ["Calibrage", "Mesure de l'air propre, qui sert ensuite de point de comparaison"],
  ["Complication", "Petite information affichée directement sur le cadran de l'Apple Watch"],
  ["COV", "Composés organiques volatils : molécules qui s'évaporent et sentent (café, parfum, solvants)"],
  ["COVT", "COV totaux, mesurés en quantité (ppb) par l'ENS160"],
  ["Dérive", "Changement lent des capteurs avec le temps"],
  ["Dynamic Island", "Zone noire en haut des iPhone récents, qui peut afficher des informations en direct"],
  ["Empreinte olfactive", "La façon dont l'ensemble des capteurs réagit à une odeur"],
  ["Fenêtre glissante", "Les 10 dernières mesures, analysées ensemble"],
  ["IA explicable", "Une IA qui dit pourquoi elle donne sa réponse"],
  ["JWT", "Jeton signé qui prouve qu'on est connecté"],
  ["Matrice de confusion", "Tableau qui montre quelles odeurs le modèle confond"],
  ["MQTT", "Protocole léger de messages pour l'IoT (publier / s'abonner)"],
  ["NOx", "Oxydes d'azote : gaz de combustion"],
  ["ppb", "Parties par milliard : nombre de molécules d'un gaz pour un milliard de molécules d'air"],
  ["Random Forest", "Modèle d'IA fait de nombreux arbres de décision qui votent"],
  ["Similarité cosinus", "Mesure de ressemblance entre deux empreintes, de 0 à 100 %"],
  ["Topic", "Canal MQTT nommé, par exemple `nose/nez-cuisine/raw`"],
  ["Validation croisée", "Façon de mesurer la précision sur des données jamais vues"],
  ["WebSocket", "Connexion ouverte en permanence qui permet d'envoyer des données en direct"],
  ["Widget", "Petit cadre d'information sur l'écran d'accueil ou l'écran verrouillé de l'iPhone"],
], [1.2, 3]);

// ---------- Document ----------

const doc = new Document({
  creator: "Seyid Cheikh",
  lastModifiedBy: "Seyid Cheikh",
  title: "La bibliothèque des odeurs — Documentation complète",
  description: "Nez électronique IoT",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: "Georgia", size: 36, bold: true, color: "1E1B4B" },
        paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 4 } } } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 28, bold: true, color: ACCENT },
        paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 23, bold: true, color: "1E1B4B" },
        paragraph: { spacing: { before: 200, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "puces", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 500, hanging: 260 } } } }] },
      { reference: "nums", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 500, hanging: 320 } } } }] },
    ],
  },
  sections: [
    { properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: couverture },
    {
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 }, pageNumbers: { start: 2 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
        new TextRun({ text: "La bibliothèque des odeurs · Seyid Cheikh · page ", size: 18, color: GRIS }),
        new TextRun({ children: [PageNumber.CURRENT], size: 18, color: GRIS }),
      ] })] }) },
      children: body,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(SORTIE, buf);
  console.log("Écrit :", SORTIE);
});
