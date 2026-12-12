import SwiftUI

/// « Pourquoi cette odeur ? » : les capteurs qui ont décidé, comparés à l'empreinte apprise.
struct WhySection: View {
    let explanation: Explanation
    let color: Color

    private var scale: Double {
        max(0.5, explanation.signals.flatMap { [abs($0.change), abs($0.learned ?? 0)] }.max() ?? 0.5)
    }

    var body: some View {
        Section {
            Text(explanation.summary).font(.body)
            if let reason = explanation.reason {
                Label(reason, systemImage: "questionmark.circle")
                    .font(.subheadline).foregroundStyle(.orange)
            }
            ForEach(explanation.signals, id: \.channel) { signal in
                row(signal)
            }
            if let sim = explanation.similarity {
                HStack {
                    Text("Ressemblance avec l'empreinte apprise")
                    Spacer()
                    Text(sim.formatted(.percent.precision(.fractionLength(0)))).bold().monospacedDigit()
                }
                .font(.subheadline)
            }
        } header: {
            Text("Pourquoi cette odeur ?")
        } footer: {
            if !explanation.signals.isEmpty {
                Text("Barre = écart actuel par rapport à l'air propre. Trait noir = valeur apprise pour cette odeur. ✓ = capteur qui confirme.")
            }
        }
    }

    private func row(_ s: Explanation.Signal) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text((s.agrees ? "✓ " : "") + s.label).font(.subheadline)
                Spacer()
                Text(signed(s.change)).font(.subheadline.bold().monospacedDigit())
                if let learned = s.learned {
                    Text("appris \(signed(learned))").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                }
            }
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(Color.secondary.opacity(0.15))
                    Capsule().fill(s.agrees ? color : Color.secondary)
                        .frame(width: geo.size.width * min(1, abs(s.change) / scale))
                    if let learned = s.learned {
                        Rectangle().fill(Color.primary)
                            .frame(width: 2, height: 12)
                            .offset(x: geo.size.width * min(1, abs(learned) / scale) - 1)
                    }
                }
            }
            .frame(height: 6)
        }
        .padding(.vertical, 2)
    }

    private func signed(_ v: Double) -> String {
        (v >= 0 ? "+" : "−") + String(format: "%.0f %%", abs(v) * 100)
    }
}
