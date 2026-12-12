import SwiftUI
import WidgetKit

// MARK: - Données de la complication

struct WatchEntry: TimelineEntry {
    let date: Date
    let nose: NezShared.Nose?
    let offline: Bool
    /// Plus haut en cas de danger : la Pile intelligente (Smart Stack) le met alors en avant.
    var relevance: TimelineEntryRelevance? {
        nose?.isDanger == true ? .init(score: 100) : .init(score: 10)
    }
}

struct WatchProvider: TimelineProvider {
    static let example = NezShared.Nose(id: "a", name: "Nez", room: "Cuisine", online: true, label: "Café", icon: "☕",
                                        colorHex: "#8B5A2B", confidence: 0.92, level: "none", ts: .now)

    func placeholder(in context: Context) -> WatchEntry { .init(date: .now, nose: Self.example, offline: false) }

    func getSnapshot(in context: Context, completion: @escaping (WatchEntry) -> Void) {
        if context.isPreview { completion(placeholder(in: context)); return }
        completion(.init(date: .now, nose: NezShared.snapshot?.selected ?? Self.example, offline: false))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<WatchEntry>) -> Void) {
        Task {
            let entry: WatchEntry
            if let snap = try? await NezShared.fetch(timeout: 6) {
                entry = .init(date: .now, nose: snap.selected, offline: false)
            } else {
                entry = .init(date: .now, nose: NezShared.snapshot?.selected, offline: true)
            }
            // watchOS choisit le rythme réel ; on demande une nouvelle lecture dans 15 minutes.
            completion(Timeline(entries: [entry], policy: .after(.now.addingTimeInterval(15 * 60))))
        }
    }
}

// MARK: - Complication

@main
struct NezWatchComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NezWatchComplication", provider: WatchProvider()) { entry in
            WatchComplicationView(entry: entry)
                .containerBackground(for: .widget) { Color.clear }
        }
        .configurationDisplayName("Le nez")
        .description("La dernière odeur reconnue, en rouge en cas de danger.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}

struct WatchComplicationView: View {
    @Environment(\.widgetFamily) private var family
    let entry: WatchEntry

    var body: some View {
        let nose = entry.nose
        let icon = nose?.icon ?? "👃"
        let label = nose?.label ?? "Ouvrir Nez"
        switch family {
        case .accessoryCircular:
            Gauge(value: nose?.confidence ?? 0) {
                Text(icon)
            } currentValueLabel: {
                Text(icon)
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .tint(nose?.tint ?? .gray)
        case .accessoryCorner:
            Text(icon)
                .font(.title2)
                .widgetLabel {
                    Gauge(value: nose?.confidence ?? 0) { Text(label) }
                        .tint(nose?.tint ?? .gray)
                }
        case .accessoryInline:
            Text("\(icon) \(label) · \(NezShared.percent(nose?.confidence))")
        default:
            VStack(alignment: .leading, spacing: 1) {
                Text("\(icon) \(label)")
                    .font(.headline).lineLimit(1)
                    .foregroundStyle(nose?.isDanger == true ? .red : .primary)
                    .widgetAccentable()
                Text("\(nose?.place ?? "Nez") · \(NezShared.percent(nose?.confidence))")
                    .font(.caption).lineLimit(1)
                if nose?.isDanger == true {
                    Text("⚠️ Aérez, coupez le gaz").font(.caption.bold()).foregroundStyle(.red)
                } else if entry.offline {
                    Label("hors ligne", systemImage: "wifi.slash").font(.caption2).foregroundStyle(.secondary)
                } else if let ts = nose?.ts {
                    Text(ts, style: .relative).font(.caption2).foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
