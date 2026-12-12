import SwiftUI
import WidgetKit

// MARK: - Données du widget

struct NezEntry: TimelineEntry {
    let date: Date
    let snapshot: NezShared.Snapshot?
    let problem: String?      // message si on n'a pas pu joindre le serveur
    var isStale: Bool { problem != nil }
}

struct NezProvider: TimelineProvider {
    func placeholder(in context: Context) -> NezEntry { .init(date: .now, snapshot: .example, problem: nil) }

    func getSnapshot(in context: Context, completion: @escaping (NezEntry) -> Void) {
        if context.isPreview { completion(placeholder(in: context)); return }
        completion(.init(date: .now, snapshot: NezShared.snapshot ?? .example, problem: nil))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<NezEntry>) -> Void) {
        Task {
            let entry: NezEntry
            do {
                entry = .init(date: .now, snapshot: try await NezShared.fetch(timeout: 6), problem: nil)
            } catch {
                entry = .init(date: .now, snapshot: NezShared.snapshot, problem: error.localizedDescription)
            }
            // iOS décide du rythme réel ; on demande une nouvelle lecture dans 15 minutes.
            completion(Timeline(entries: [entry], policy: .after(.now.addingTimeInterval(15 * 60))))
        }
    }
}

extension NezShared.Snapshot {
    static let example = NezShared.Snapshot(noses: [
        .init(id: "a", name: "Nez", room: "Cuisine", online: true, label: "Café", icon: "☕", colorHex: "#8B5A2B",
              confidence: 0.92, level: "none", ts: .now),
        .init(id: "b", name: "Nez", room: "Salon", online: true, label: "Air ambiant", icon: "🌿", colorHex: "#34C759",
              confidence: 0.88, level: "none", ts: .now),
        .init(id: "c", name: "Nez", room: "Frigo", online: true, label: "Fromage", icon: "🧀", colorHex: "#E0B000",
              confidence: 0.81, level: "info", ts: .now),
    ], selectedId: "a", fetchedAt: .now)
}

private func nezColor(_ hex: String?) -> Color {
    guard let hex else { return .secondary }
    var v: UInt64 = 0
    Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
    return Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
}

private func percent(_ v: Double?) -> String { v.map { "\(Int(($0 * 100).rounded())) %" } ?? "—" }

// MARK: - Widget

struct NezHomeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NezHomeWidget", provider: NezProvider()) { entry in
            NezWidgetView(entry: entry)
        }
        .configurationDisplayName("Le nez")
        .description("La dernière odeur reconnue par vos nez électroniques.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct NezWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: NezEntry

    var body: some View {
        content
            .containerBackground(for: .widget) { background }
    }

    @ViewBuilder private var content: some View {
        if let snap = entry.snapshot, let nose = snap.selected {
            switch family {
            case .systemMedium: MediumView(nose: nose, others: snap.noses.filter { $0.id != nose.id }.sorted { ($0.online ? 0 : 1) < ($1.online ? 0 : 1) }, entry: entry)
            case .accessoryCircular: CircularView(nose: nose)
            case .accessoryRectangular: RectangularView(nose: nose)
            case .accessoryInline: Text("\(nose.icon ?? "👃") \(nose.label ?? "En attente") · \(percent(nose.confidence))")
            default: SmallView(nose: nose, entry: entry)
            }
        } else {
            VStack(spacing: 6) {
                Text("👃").font(.largeTitle)
                Text(entry.problem ?? "Ouvrez l'app Nez pour commencer.")
                    .font(.caption).multilineTextAlignment(.center).foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder private var background: some View {
        if let nose = entry.snapshot?.selected, nose.isDanger, family == .systemSmall || family == .systemMedium {
            LinearGradient(colors: [Color.red.opacity(0.35), Color.red.opacity(0.12)], startPoint: .top, endPoint: .bottom)
        } else if family == .systemSmall || family == .systemMedium {
            Color(.systemBackground)
        } else {
            Color.clear
        }
    }
}

/// Petit carré : une odeur, en grand.
private struct SmallView: View {
    let nose: NezShared.Nose
    let entry: NezEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top) {
                Text(nose.icon ?? "👃").font(.system(size: 38))
                Spacer()
                Text(percent(nose.confidence)).font(.caption.bold().monospacedDigit())
                    .foregroundStyle(nose.isDanger ? .red : nezColor(nose.colorHex))
            }
            Spacer(minLength: 0)
            Text(nose.label ?? "En attente").font(.headline).lineLimit(2).minimumScaleFactor(0.7)
                .foregroundStyle(nose.isDanger ? .red : .primary)
            Text(nose.place).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            Footer(nose: nose, entry: entry)
        }
    }
}

/// Rectangle : l'odeur choisie + les autres pièces.
private struct MediumView: View {
    let nose: NezShared.Nose
    let others: [NezShared.Nose]
    let entry: NezEntry

    var body: some View {
        HStack(spacing: 14) {
            SmallView(nose: nose, entry: entry)
            Divider()
            VStack(alignment: .leading, spacing: 8) {
                Text("Autres pièces").font(.caption2.weight(.semibold)).foregroundStyle(.secondary).textCase(.uppercase)
                ForEach(others.prefix(3)) { o in
                    HStack(spacing: 6) {
                        Text(o.icon ?? "👃")
                        VStack(alignment: .leading, spacing: 0) {
                            Text(o.label ?? "En attente").font(.caption.weight(.semibold)).lineLimit(1)
                                .foregroundStyle(o.isDanger ? .red : .primary)
                            Text(o.place).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                        }
                        Spacer(minLength: 0)
                        Text(percent(o.confidence)).font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                    }
                }
                if others.isEmpty { Text("Un seul nez pour l'instant.").font(.caption).foregroundStyle(.secondary) }
                Spacer(minLength: 0)
            }
        }
    }
}

private struct Footer: View {
    let nose: NezShared.Nose
    let entry: NezEntry

    var body: some View {
        Group {
            if entry.isStale {
                Label("hors ligne", systemImage: "wifi.slash")
            } else if let ts = nose.ts {
                Text(ts, style: .relative)
            }
        }
        .font(.caption2).foregroundStyle(.tertiary).lineLimit(1)
    }
}

/// Écran verrouillé, rond.
private struct CircularView: View {
    let nose: NezShared.Nose
    var body: some View {
        Gauge(value: nose.confidence ?? 0) {
            Text(nose.icon ?? "👃")
        } currentValueLabel: {
            Text(nose.icon ?? "👃")
        }
        .gaugeStyle(.accessoryCircularCapacity)
    }
}

/// Écran verrouillé, rectangle.
private struct RectangularView: View {
    let nose: NezShared.Nose
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text("\(nose.icon ?? "👃") \(nose.label ?? "En attente")").font(.headline).lineLimit(1)
            Text("\(nose.place) · \(percent(nose.confidence))").font(.caption).lineLimit(1)
            if nose.isDanger { Text("⚠️ Danger").font(.caption.bold()) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
