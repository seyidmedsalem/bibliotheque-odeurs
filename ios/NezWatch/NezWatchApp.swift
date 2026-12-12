import SwiftUI

/// App Apple Watch « Nez » : l'odeur de chaque pièce, l'alerte danger au poignet et la démo.
@main
struct NezWatchApp: App {
    @Environment(\.scenePhase) private var phase

    init() {
        WatchConnector.shared.activate()
        WatchModel.requestNotifications()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .onChange(of: phase) { _, newPhase in
            // « inactive » = écran assombri (poignet baissé) : l'app reste ouverte, on continue de surveiller.
            if newPhase == .background {
                WatchModel.shared.stopLive()
            } else {
                if !WatchModel.shared.connected { WatchConnector.shared.askPhone() }
                WatchModel.shared.startLive()
            }
        }
        .backgroundTask(.appRefresh(WatchModel.refreshTaskId)) {
            await WatchModel.backgroundCheck()
        }
    }
}

// MARK: - Écrans

struct ContentView: View {
    @State private var model = WatchModel.shared

    var body: some View {
        NavigationStack {
            if !model.connected {
                NotConnectedView()
            } else if model.orderedNoses.isEmpty {
                VStack(spacing: 8) {
                    ProgressView()
                    Text(model.problem ?? "Lecture du nez…")
                        .font(.footnote).multilineTextAlignment(.center).foregroundStyle(.secondary)
                }
            } else {
                TabView(selection: $model.page) {
                    ForEach(model.orderedNoses) { nose in
                        NoseView(nose: nose, problem: model.problem)
                            .tag(Optional(nose.id))
                    }
                    ActionsView(model: model)
                        .tag(Optional("actions"))
                }
                .tabViewStyle(.verticalPage)
            }
        }
        .sheet(item: $model.alertNose) { nose in
            DangerView(nose: nose)
        }
    }
}

/// Une page par nez : l'odeur en grand.
struct NoseView: View {
    let nose: NezShared.Nose
    let problem: String?

    var body: some View {
        VStack(spacing: 4) {
            HStack {
                Text(nose.place).font(.footnote.weight(.semibold)).lineLimit(1)
                Spacer()
                if !nose.online {
                    Image(systemName: "wifi.slash").font(.caption2).foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
            Gauge(value: nose.confidence ?? 0) {
                EmptyView()
            } currentValueLabel: {
                Text(nose.icon ?? "👃").font(.system(size: 30))
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .tint(nose.tint)
            .scaleEffect(1.25)
            .padding(.vertical, 6)
            Text(nose.label ?? "En attente")
                .font(.title3.weight(.bold)).lineLimit(2).minimumScaleFactor(0.6)
                .multilineTextAlignment(.center)
                .foregroundStyle(nose.isDanger ? .red : .primary)
            Text(NezShared.percent(nose.confidence))
                .font(.footnote.monospacedDigit()).foregroundStyle(.secondary)
            Spacer(minLength: 0)
            if nose.isDanger {
                Text("Aérez et coupez l'arrivée de gaz")
                    .font(.caption2.weight(.semibold)).multilineTextAlignment(.center)
            } else if let problem {
                Label(problem, systemImage: "exclamationmark.triangle")
                    .font(.caption2).foregroundStyle(.orange).lineLimit(2)
            } else if let ts = nose.ts {
                (Text("il y a ") + Text(ts, style: .relative)).font(.caption2).foregroundStyle(.tertiary)
            }
        }
        .padding(.horizontal, 4)
        .containerBackground(nose.tint.gradient.opacity(nose.isDanger ? 0.8 : 0.35), for: .tabView)
    }
}

/// Dernière page : lancer la démo, actualiser.
struct ActionsView: View {
    let model: WatchModel

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                Button {
                    Task { await model.startDemo() }
                } label: {
                    Label("Lancer la démo", systemImage: "play.fill")
                }
                .tint(.indigo)
                .disabled(model.demoBusy)
                if let msg = model.demoMessage {
                    Text(msg).font(.caption2).multilineTextAlignment(.center).foregroundStyle(.secondary)
                }
                Button {
                    Task { await model.refresh() }
                } label: {
                    Label("Actualiser", systemImage: "arrow.clockwise")
                }
                if let server = NezShared.connection?.server {
                    Text(server).font(.system(size: 10)).foregroundStyle(.tertiary).lineLimit(1)
                }
            }
        }
        .containerBackground(Color.indigo.gradient.opacity(0.3), for: .tabView)
    }
}

/// Fenêtre rouge quand un nez détecte un danger.
struct DangerView: View {
    let nose: NezShared.Nose
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text(nose.icon ?? "⚠️").font(.system(size: 44))
                Text(nose.label ?? "Danger").font(.title3.weight(.bold)).multilineTextAlignment(.center)
                Text("\(nose.place) · \(NezShared.percent(nose.confidence))").font(.footnote)
                Text("Aérez et coupez l'arrivée de gaz.")
                    .font(.footnote.weight(.semibold)).multilineTextAlignment(.center).padding(.top, 4)
                Button("Compris") { dismiss() }.padding(.top, 6)
            }
        }
        .background(Rectangle().fill(Color.red.gradient).opacity(0.85).ignoresSafeArea())
    }
}

/// Avant la première connexion.
struct NotConnectedView: View {
    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                Text("👃").font(.system(size: 40))
                Text("Nez").font(.headline)
                Text("Ouvrez l'app Nez sur l'iPhone et connectez-vous : la montre recevra la connexion toute seule.")
                    .font(.footnote).multilineTextAlignment(.center).foregroundStyle(.secondary)
                Button {
                    WatchConnector.shared.askPhone()
                } label: {
                    Label("Réessayer", systemImage: "iphone")
                }
            }
        }
    }
}
