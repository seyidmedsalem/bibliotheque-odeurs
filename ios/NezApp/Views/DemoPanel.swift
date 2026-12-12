import SwiftUI

/// Bouton « Démo » de la barre du haut (écran Direct).
struct DemoButton: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        Button {
            Task { await store.startDemo() }
        } label: {
            Label("Démo", systemImage: "play.circle.fill")
        }
        .disabled(store.demo?.running == true)
        .accessibilityLabel("Lancer la démo de 2 minutes")
    }
}

/// Panneau flottant qui suit le scénario de la démo, au-dessus des onglets.
struct DemoPanel: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        if let d = store.demo, d.running, d.steps.indices.contains(d.step) {
            let step = d.steps[d.step]
            let danger = step.odor == "Fuite de gaz"
            let left = max(0, d.total - d.elapsed)
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("Démo · étape \(d.step + 1)/\(d.steps.count)")
                        .font(.footnote.weight(.semibold))
                        .foregroundStyle(danger ? Color.red : Color.secondary)
                    Spacer()
                    Text(String(format: "%d:%02d", left / 60, left % 60))
                        .font(.footnote.monospacedDigit()).foregroundStyle(.secondary)
                }
                Text(step.title).font(.headline)
                Text(step.text).font(.subheadline).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                progress(d)
                Button("Arrêter la démo") { Task { await store.stopDemo() } }
                    .font(.subheadline.weight(.medium))
                    .buttonStyle(.bordered)
            }
            .padding(14)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
                .stroke(danger ? Color.red : Color.clear, lineWidth: 2))
            .shadow(color: .black.opacity(0.15), radius: 12, y: 4)
            .padding(.horizontal, 12)
            .padding(.bottom, 60)  // au-dessus de la barre d'onglets
            .transition(.move(edge: .bottom).combined(with: .opacity))
            .animation(.easeInOut, value: d.step)
        }
    }

    /// Une barre par étape, proportionnelle à sa durée.
    private func progress(_ d: DemoStatus) -> some View {
        GeometryReader { geo in
            let spacing: CGFloat = 4
            let usable = geo.size.width - spacing * CGFloat(d.steps.count - 1)
            HStack(spacing: spacing) {
                ForEach(Array(d.steps.enumerated()), id: \.offset) { i, st in
                    let before = d.steps.prefix(i).reduce(0) { $0 + $1.duration }
                    let fill = min(1, max(0, Double(d.elapsed - before) / Double(st.duration)))
                    let width = usable * CGFloat(st.duration) / CGFloat(max(d.total, 1))
                    ZStack(alignment: .leading) {
                        Capsule().fill(Color.secondary.opacity(0.2))
                        Capsule().fill(st.odor == "Fuite de gaz" ? Color.red : Color.indigo)
                            .frame(width: width * fill)
                    }
                    .frame(width: width)
                }
            }
        }
        .frame(height: 6)
        .animation(.linear(duration: 0.9), value: d.elapsed)
    }
}
