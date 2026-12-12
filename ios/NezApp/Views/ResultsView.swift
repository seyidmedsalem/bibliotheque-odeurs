import Charts
import SwiftUI

/// Ce que le nez obtient sur de vraies mesures (jeu de données UCI), présenté honnêtement.
struct ResultsView: View {
    @Environment(AppStore.self) private var store
    @State private var error: String?
    @State private var byRecording = true

    var body: some View {
        Group {
            if let r = store.results {
                content(r)
            } else if let error {
                ContentUnavailableView("Résultats indisponibles", systemImage: "chart.bar.xaxis", description: Text(error))
            } else {
                ProgressView()
            }
        }
        .navigationTitle("Résultats")
        .navigationBarTitleDisplayMode(.large)
        .task { error = await store.loadResults() }
    }

    // MARK: - Contenu

    private func content(_ r: RealResults) -> some View {
        let chance = 1.0 / Double(max(r.classes.count, 1))
        let matrix = byRecording ? r.matriceParEnregistrement : r.matriceParFenetre
        let rows = perClass(matrix, r.classes)
        return List {
            Section {
                Text("Le nez reconnaît-il des odeurs **mesurées par de vrais capteurs**, qu'il n'a jamais vues pendant son apprentissage ?")
                    .font(.body)
                Text("Données : \(r.source), licence CC BY 4.0. Le nez apprend sur \(r.enregistrementsApprentissage) enregistrements et il est testé sur \(r.enregistrementsTest) autres, mis de côté dès le début.")
                    .font(.footnote).foregroundStyle(.secondary)
            } header: { Text("La question") }

            Section {
                HStack(spacing: 0) {
                    bigNumber(r.precisionParEnregistrement, "enregistrements\nbien reconnus", .green)
                    Divider()
                    bigNumber(r.precisionParFenetre, "fenêtres de 10 s\nbien reconnues", .blue)
                    Divider()
                    bigNumber(chance, "au hasard\n(1 chance sur 3)", .secondary)
                }
                .padding(.vertical, 6)
            } footer: {
                Text("Le nez fait \(String(format: "%.1f", r.precisionParEnregistrement / chance)) fois mieux que le hasard.")
            }

            Section {
                Picker("Mesure", selection: $byRecording) {
                    Text("Par enregistrement").tag(true)
                    Text("Par fenêtre").tag(false)
                }
                .pickerStyle(.segmented)
                Chart {
                    ForEach(rows, id: \.name) { row in
                        BarMark(x: .value("Odeur", "\(icon(row.name)) \(short(row.name))"), y: .value("Réussite", row.recall * 100))
                            .foregroundStyle(color(row.name))
                            .cornerRadius(6)
                            .annotation(position: .top) {
                                Text("\(Int((row.recall * 100).rounded())) %").font(.caption.bold())
                            }
                    }
                    RuleMark(y: .value("Hasard", chance * 100))
                        .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 4]))
                        .foregroundStyle(.secondary)
                        .annotation(position: .top, alignment: .leading) {
                            Text("hasard").font(.caption2).foregroundStyle(.secondary)
                        }
                }
                .chartYScale(domain: 0...105)
                .chartYAxis {
                    AxisMarks(values: [0, 25, 50, 75, 100]) { value in
                        AxisGridLine()
                        AxisValueLabel { if let v = value.as(Int.self) { Text("\(v) %") } }
                    }
                }
                .frame(height: 200)
                .padding(.vertical, 6)
            } header: { Text("Réussite par odeur") }

            Section {
                matrixGrid(matrix, r.classes)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 8)
            } header: {
                Text("Matrice de confusion")
            } footer: {
                Text("Ligne = odeur réelle, colonne = ce que le nez a répondu. Les bonnes réponses sont sur la diagonale verte.")
            }

            Section { meaning(rows) } header: { Text("Ce que ça veut dire") }

            Section {
                Text("Les enregistrements de test sont **séparés avant l'apprentissage**. Si on mélangeait des morceaux d'un même enregistrement entre apprentissage et test, le nez « reconnaîtrait » des mesures presque identiques à celles qu'il a déjà vues, et le score serait gonflé.")
                if let cv = store.modelInfo?.meta.accuracy {
                    Text("C'est le cas du score affiché dans « Modèle de reconnaissance » (**\(cv.formatted(.percent.precision(.fractionLength(0))))**) : il sert à vérifier l'apprentissage, pas à mesurer la vraie qualité.")
                }
            } header: { Text("Pourquoi un résultat honnête") }
            .font(.subheadline)

            Section {
                Label("Seulement 3 odeurs et \(r.enregistrementsApprentissage + r.enregistrementsTest) enregistrements.", systemImage: "number")
                Label("Les capteurs UCI ne sont pas ceux du projet : il faudra refaire la mesure avec le vrai nez ESP32.", systemImage: "cpu")
                Label("Le nez a besoin de temps : sur les 3 premières minutes seulement, la réussite tombait à environ 45 %.", systemImage: "clock")
            } header: { Text("Limites et suite") }
            .font(.subheadline)
        }
        .listStyle(.insetGrouped)
    }

    // MARK: - Morceaux

    private func bigNumber(_ value: Double, _ label: String, _ tint: Color) -> some View {
        VStack(spacing: 4) {
            Text(value.formatted(.percent.precision(.fractionLength(0))))
                .font(.title.bold()).monospacedDigit().foregroundStyle(tint)
            Text(label).font(.caption2).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
    }

    private func matrixGrid(_ matrix: [[Int]], _ classes: [String]) -> some View {
        let maxV = Double(matrix.flatMap { $0 }.max() ?? 1)
        return Grid(horizontalSpacing: 4, verticalSpacing: 4) {
            GridRow {
                Text("")
                ForEach(classes, id: \.self) { Text(icon($0)).font(.title3) }
            }
            ForEach(Array(matrix.enumerated()), id: \.offset) { i, row in
                GridRow {
                    Text(icon(classes[i])).font(.title3)
                    ForEach(Array(row.enumerated()), id: \.offset) { j, v in
                        Text("\(v)")
                            .font(.subheadline.weight(.semibold).monospacedDigit())
                            .foregroundStyle(v == 0 ? .secondary : .primary)
                            .frame(minWidth: 54, minHeight: 40)
                            .background(RoundedRectangle(cornerRadius: 8)
                                .fill((i == j ? Color.green : Color.orange).opacity(v == 0 ? 0.05 : 0.15 + 0.5 * Double(v) / maxV)))
                    }
                }
            }
        }
    }

    @ViewBuilder
    private func meaning(_ rows: [ClassScore]) -> some View {
        if let best = rows.max(by: { $0.recall < $1.recall }), let worst = rows.min(by: { $0.recall < $1.recall }) {
            Text("\(icon(best.name)) **\(best.name)** est l'odeur la mieux reconnue (\(pct(best.recall))).")
            if let other = worst.confusedWith {
                Text("\(icon(worst.name)) **\(worst.name)** est la plus difficile (\(pct(worst.recall))) : elle est souvent prise pour **\(other)** (\(pct(worst.confusedShare)) des cas).")
                if worst.name == "Fruit trop mûr" && other == "Vin" {
                    Text("C'est logique : une banane trop mûre fermente et dégage de l'**éthanol**, comme le vin.")
                        .foregroundStyle(.secondary)
                }
            }
        }
    }

    // MARK: - Calculs

    struct ClassScore {
        let name: String
        let recall: Double
        let confusedWith: String?
        let confusedShare: Double
    }

    /// Pour chaque odeur réelle : part bien reconnue, et l'odeur avec laquelle elle est le plus confondue.
    private func perClass(_ m: [[Int]], _ classes: [String]) -> [ClassScore] {
        classes.indices.map { i in
            let total = Double(max(m[i].reduce(0, +), 1))
            let others = m[i].indices.filter { $0 != i && m[i][$0] > 0 }
            let worst = others.max { m[i][$0] < m[i][$1] }
            return ClassScore(name: classes[i], recall: Double(m[i][i]) / total,
                              confusedWith: worst.map { classes[$0] },
                              confusedShare: worst.map { Double(m[i][$0]) / total } ?? 0)
        }
    }

    private func odor(_ name: String) -> Odor? { store.odors.first { $0.name == name } }
    private func icon(_ name: String) -> String { odor(name)?.icon ?? "❔" }
    private func color(_ name: String) -> Color { Color(hex: odor(name)?.color ?? "#5856D6") }
    private func short(_ name: String) -> String { name == "Fruit trop mûr" ? "Fruit mûr" : name }
    private func pct(_ v: Double) -> String { v.formatted(.percent.precision(.fractionLength(0))) }
}
