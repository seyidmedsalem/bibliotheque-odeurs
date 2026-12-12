import { useNavigate } from "react-router-dom";
import { useStore } from "../store";

/** Bouton « Mode démo » de la barre latérale. */
export function DemoButton() {
  const s = useStore();
  const navigate = useNavigate();
  if (s.demo?.running) return null;
  return (
    <button className="btn block demo-start"
      onClick={() => { navigate("/"); void s.startDemo(); }}>
      ▶ Mode démo (2 min)
    </button>
  );
}

/** Panneau flottant qui suit le scénario de la démo, visible sur toutes les pages. */
export function DemoPanel() {
  const s = useStore();
  const d = s.demo;
  if (!d?.running) return null;
  const step = d.steps[d.step];
  const left = Math.max(0, d.total - d.elapsed);
  const danger = step?.odor === "Fuite de gaz";
  return (
    <div className="demo-panel" style={{ borderColor: danger ? "var(--danger)" : "var(--hair)" }}>
      <div className="row between">
        <div className="kicker" style={{ color: danger ? "var(--danger)" : undefined }}>
          Démo · étape {d.step + 1}/{d.steps.length}
        </div>
        <span className="muted small" style={{ fontVariantNumeric: "tabular-nums" }}>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </span>
      </div>
      <div style={{ fontWeight: 700, fontSize: 18, marginTop: 4 }}>{step?.title}</div>
      <div className="muted small" style={{ marginTop: 2 }}>{step?.text}</div>
      <div className="demo-steps">
        {d.steps.map((st, i) => {
          const before = d.steps.slice(0, i).reduce((a, x) => a + x.duration, 0);
          const fill = Math.min(1, Math.max(0, (d.elapsed - before) / st.duration));
          return (
            <div key={i} title={st.title} style={{ flex: st.duration }}>
              <div style={{ width: `${fill * 100}%`, background: st.odor === "Fuite de gaz" ? "var(--danger)" : "var(--gold)" }} />
            </div>
          );
        })}
      </div>
      <button className="ghost" style={{ marginTop: 10 }} onClick={() => void s.stopDemo()}>Arrêter la démo</button>
    </div>
  );
}
