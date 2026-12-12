import ActivityKit
import SwiftUI
import WidgetKit

@main
struct NezWidgetsBundle: WidgetBundle {
    var body: some Widget {
        NezHomeWidget()
        NezLiveActivity()
    }
}

/// L'odeur en direct dans la Dynamic Island et sur l'écran verrouillé.
struct NezLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NezActivityAttributes.self) { context in
            LockScreenView(state: context.state)
                .activityBackgroundTint(context.state.isDanger ? Color.red.opacity(0.25) : nil)
        } dynamicIsland: { context in
            let s = context.state
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(s.icon).font(.system(size: 40))
                        .padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ConfidenceRing(state: s, size: 44)
                        .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(s.label).font(.headline).foregroundStyle(s.isDanger ? Color.red : Color.white)
                            .lineLimit(1).minimumScaleFactor(0.7)
                        Text(s.place).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                    }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    BottomLine(state: s)
                }
            } compactLeading: {
                Text(s.icon)
            } compactTrailing: {
                Text(s.percent).font(.caption.bold().monospacedDigit())
                    .foregroundStyle(s.isDanger ? Color.red : s.tint)
            } minimal: {
                Text(s.icon)
            }
            .keylineTint(s.isDanger ? Color.red : s.tint)
        }
    }
}

/// Bannière de l'écran verrouillé.
private struct LockScreenView: View {
    let state: NezActivityAttributes.ContentState

    var body: some View {
        HStack(spacing: 14) {
            Text(state.icon).font(.system(size: 38))
            VStack(alignment: .leading, spacing: 3) {
                Text(state.label).font(.headline).foregroundStyle(state.isDanger ? Color.red : Color.primary)
                Text("👃 \(state.place)").font(.subheadline).foregroundStyle(.secondary)
                BottomLine(state: state)
            }
            Spacer(minLength: 0)
            ConfidenceRing(state: state, size: 50)
        }
        .padding(16)
    }
}

/// Ligne du bas : étape de la démo, consigne de sécurité, ou rien.
private struct BottomLine: View {
    let state: NezActivityAttributes.ContentState

    var body: some View {
        if let demo = state.demoTitle {
            VStack(alignment: .leading, spacing: 4) {
                Text(demo).font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                ProgressView(value: state.demoProgress ?? 0)
                    .tint(state.isDanger ? Color.red : Color.indigo)
            }
        } else if state.isDanger {
            Text("⚠️ Aérez et coupez l'arrivée de gaz.").font(.caption.bold()).foregroundStyle(.red)
        }
    }
}

/// Anneau de confiance aux couleurs de l'odeur.
private struct ConfidenceRing: View {
    let state: NezActivityAttributes.ContentState
    let size: CGFloat

    var body: some View {
        let tint = state.isDanger ? Color.red : state.tint
        ZStack {
            Circle().stroke(tint.opacity(0.25), lineWidth: 4)
            Circle().trim(from: 0, to: state.confidence)
                .stroke(tint, style: StrokeStyle(lineWidth: 4, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(Int((state.confidence * 100).rounded()))")
                .font(.system(size: size * 0.32, weight: .bold).monospacedDigit())
        }
        .frame(width: size, height: size)
    }
}
