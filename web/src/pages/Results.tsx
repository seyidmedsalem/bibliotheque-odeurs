import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { api, type Results as ResultsData } from "../api";
import { Empty, Kicker, PageHeader, StatTile } from "../components/ui";
import { useStore } from "../store";

const pct = (v: number) => `${Math.round(v * 100)} %`;

/** Pour chaque odeur réelle : part bien reconnue, et l'odeur avec laquelle elle est le plus confondue. */
function perClass(m: number[][], classes: string[]) {
  return classes.map((name, i) => {
    const total = m[i].reduce((a, b) => a + b, 0) || 1;
    let worst = -1;
    m[i].forEach((v, j) => { if (j !== i && v > 0 && (worst < 0 || v > m[i][worst])) worst = j; });
    return {
      name, total, recall: m[i][i] / total,
      confusedWith: worst >= 0 ? classes[worst] : null, confusedShare: worst >= 0 ? m[i][worst] / total : 0,
    };
  });
}

export default function Results() {
  const s = useStore();
  const [data, setData] = useState<ResultsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [byRecording, setByRecording] = useState(true);

  useEffect(() => {
    api<ResultsData>("GET", "/api/results").then(setData).catch((e) => setError((e as Error).message));
  }, []);

  if (error) return (<><PageHeader kicker="Démarche scientifique" title="Résultats" /><Empty title="Résultats indisponibles">{error}</Empty></>);
  if (!data) return <PageHeader kicker="Démarche scientifique" title="Résultats" />;

  const chance = 1 / data.classes.length;
  const matrix = byRecording ? data.matrice_par_enregistrement : data.matrice_par_fenetre;
  const rows = perClass(matrix, data.classes);
  const best = [...rows].sort((a, b) => b.recall - a.recall)[0];
  const worst = [...rows].sort((a, b) => a.recall - b.recall)[0];
  const max = Math.max(...matrix.flat(), 1);
  const odorOf = (name: string) => s.odors.find((o) => o.name === name);
  const color = (name: string) => odorOf(name)?.color ?? "var(--gold)";
  const icon = (name: string) => odorOf(name)?.icon ?? "❔";
  const cv = s.model?.meta.accuracy;

  return (
    <>
      <PageHeader kicker="Démarche scientifique" title="Résultats sur de vraies mesures" />
      <div className="stack">
        <div className="glass stack" style={{ gap: 8 }}>
          <Kicker>La question</Kicker>
          <div style={{ fontSize: 17, lineHeight: 1.45 }}>
            Le nez reconnaît-il des odeurs <b>mesurées par de vrais capteurs</b>, qu'il n'a jamais vues pendant son apprentissage ?
          </div>
          <div className="muted small">
            Données : {data.source}, licence CC BY 4.0. 8 capteurs de gaz réels, une mesure par seconde.
            Le nez apprend sur <b>{data.enregistrements_apprentissage} enregistrements</b> et il est testé sur
            <b> {data.enregistrements_test} autres</b>, mis de côté dès le début.
          </div>
        </div>

        <div className="grid grid-3">
          <StatTile value={pct(data.precision_par_enregistrement)} label="enregistrements bien reconnus" color="var(--mint)" />
          <StatTile value={pct(data.precision_par_fenetre)} label="fenêtres de 10 s bien reconnues" color="var(--sky)" />
          <StatTile value={pct(chance)} label="au hasard (1 chance sur 3)" color="var(--muted)" />
        </div>

        <div className="grid grid-2">
          <div className="glass stack" style={{ gap: 12 }}>
            <div className="row between wrap">
              <Kicker>Réussite par odeur</Kicker>
              <div className="row" style={{ gap: 6 }}>
                <button className={`chip${byRecording ? " active" : ""}`} onClick={() => setByRecording(true)}>Par enregistrement</button>
                <button className={`chip${!byRecording ? " active" : ""}`} onClick={() => setByRecording(false)}>Par fenêtre</button>
              </div>
            </div>
            <div style={{ height: 230 }}>
              <ResponsiveContainer>
                <BarChart data={rows.map((r) => ({ name: `${icon(r.name)} ${r.name}`, v: Math.round(r.recall * 100), c: color(r.name) }))}
                  margin={{ top: 22, right: 8, left: -18, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fill: "var(--muted)", fontSize: 12 }} stroke="transparent" interval={0} />
                  <YAxis domain={[0, 100]} tick={{ fill: "var(--muted)", fontSize: 11 }} stroke="transparent" unit=" %" />
                  <ReferenceLine y={Math.round(chance * 100)} stroke="var(--muted)" strokeDasharray="4 4"
                    label={{ value: "hasard", position: "insideBottomLeft", fill: "var(--muted)", fontSize: 11 }} />
                  <Bar dataKey="v" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                    {rows.map((r) => <Cell key={r.name} fill={color(r.name)} />)}
                    <LabelList dataKey="v" position="top" formatter={(v: number) => `${v} %`} style={{ fill: "var(--ink)", fontSize: 12, fontWeight: 600 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass stack scroll-x" style={{ gap: 10 }}>
            <Kicker>Matrice de confusion</Kicker>
            <div className="muted small">Ligne = odeur réelle, colonne = ce que le nez a répondu. La diagonale (en vert) = bonnes réponses.</div>
            <table className="matrix" style={{ fontSize: 14 }}>
              <tbody>
                <tr><td />{data.classes.map((c) => <td key={c} title={c} style={{ fontSize: 20 }}>{icon(c)}</td>)}</tr>
                {matrix.map((row, i) => (
                  <tr key={i}>
                    <td title={data.classes[i]} style={{ fontSize: 20 }}>{icon(data.classes[i])}</td>
                    {row.map((v, j) => (
                      <td key={j} style={{
                        minWidth: 56, height: 44, fontWeight: 600,
                        background: `color-mix(in srgb, ${i === j ? "var(--mint)" : "var(--ember)"} ${v ? 15 + 60 * (v / max) : 4}%, transparent)`,
                      }}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row wrap small muted" style={{ gap: 14 }}>
              {data.classes.map((c) => <span key={c}>{icon(c)} {c}</span>)}
            </div>
          </div>
        </div>

        <div className="glass stack" style={{ gap: 10 }}>
          <Kicker>Ce que ça veut dire</Kicker>
          <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.6 }}>
            <li>
              Le nez fait <b>{(data.precision_par_enregistrement / chance).toFixed(1)} fois mieux que le hasard</b> sur des mesures qu'il n'avait jamais vues.
            </li>
            <li>
              {icon(best.name)} <b>{best.name}</b> est l'odeur la mieux reconnue ({pct(best.recall)}).
            </li>
            <li>
              {icon(worst.name)} <b>{worst.name}</b> est la plus difficile ({pct(worst.recall)})
              {worst.confusedWith && <> : elle est souvent prise pour <b>{worst.confusedWith}</b> ({pct(worst.confusedShare)} des cas)</>}.
              {worst.name === "Fruit trop mûr" && worst.confusedWith === "Vin" &&
                <> C'est logique : une banane trop mûre fermente et dégage de l'<b>éthanol</b>, comme le vin.</>}
            </li>
          </ul>
        </div>

        <div className="grid grid-2">
          <div className="glass stack" style={{ gap: 8 }}>
            <Kicker>Pourquoi un résultat honnête</Kicker>
            <div className="small" style={{ lineHeight: 1.55 }}>
              Les enregistrements de test sont <b>séparés avant l'apprentissage</b>. Si on mélangeait des morceaux
              d'un même enregistrement entre apprentissage et test, le nez « reconnaîtrait » des mesures presque identiques
              à celles qu'il a déjà vues, et le score serait gonflé.
              {cv !== undefined && <> C'est le cas du score affiché dans l'onglet Apprendre (<b>{pct(cv)}</b>) : il mélange données
                simulées et réelles, et des fenêtres d'un même enregistrement. Il sert à vérifier l'apprentissage, pas à mesurer la vraie qualité.</>}
            </div>
          </div>
          <div className="glass stack" style={{ gap: 8 }}>
            <Kicker>Limites et suite</Kicker>
            <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.55 }}>
              <li>Seulement 3 odeurs dans ce jeu de données, et peu d'enregistrements ({data.enregistrements_apprentissage + data.enregistrements_test}).</li>
              <li>Les capteurs UCI ne sont pas ceux du projet : il faudra refaire la mesure avec le vrai nez ESP32.</li>
              <li>Le nez a besoin de temps : en ne regardant que les 3 premières minutes de chaque odeur, la réussite tombait à environ 45 %.</li>
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
