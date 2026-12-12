import AppIntents
import SwiftUI

// Siri et l'app Raccourcis : « Dis Siri, qu'est-ce que ça sent avec Nez ? »
// Pas besoin de compte Apple payant : ce sont des « App Shortcuts », disponibles dès l'installation.

// MARK: - Un nez (pour « quelle odeur dans la cuisine ? »)

struct NoseEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "Nez"
    static var defaultQuery = NoseQuery()

    let id: String
    let name: String
    let room: String?

    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(room ?? name)", subtitle: room == nil ? nil : "\(name)")
    }

    init(_ n: NezShared.Nose) { id = n.id; name = n.name; room = n.room }
}

struct NoseQuery: EntityQuery {
    private func all() async -> [NezShared.Nose] {
        (try? await NezShared.fetch())?.noses ?? NezShared.snapshot?.noses ?? []
    }
    func entities(for identifiers: [String]) async throws -> [NoseEntity] {
        await all().filter { identifiers.contains($0.id) }.map(NoseEntity.init)
    }
    func suggestedEntities() async throws -> [NoseEntity] { await all().map(NoseEntity.init) }
}

// MARK: - Phrases

enum NezSpeech {
    static func sentence(for n: NezShared.Nose) -> String {
        let place = n.place
        guard n.online else { return "Le nez « \(place) » est hors ligne." }
        guard let label = n.label, let c = n.confidence else { return "\(place) : le nez analyse encore l'air." }
        let pct = "\(Int((c * 100).rounded())) %"
        if n.isDanger { return "Attention ! \(place) : « \(label) » détecté, sûr à \(pct). Aérez et éloignez-vous." }
        if label == "Odeur inconnue" { return "\(place) : je ne reconnais pas encore cette odeur." }
        if label == "Air ambiant" { return "\(place) : l'air est propre, sûr à \(pct)." }
        return "\(place) : je reconnais « \(label) », sûr à \(pct)."
    }
}

struct SmellSnippet: View {
    let nose: NezShared.Nose
    var body: some View {
        HStack(spacing: 14) {
            Text(nose.icon ?? "👃").font(.system(size: 44))
            VStack(alignment: .leading, spacing: 2) {
                Text(nose.label ?? "En attente").font(.headline).foregroundStyle(nose.isDanger ? .red : .primary)
                Text(nose.place).font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer()
            if let c = nose.confidence {
                Text("\(Int((c * 100).rounded())) %").font(.title2.bold().monospacedDigit())
                    .foregroundStyle(nose.isDanger ? .red : .primary)
            }
        }
        .padding()
    }
}

// MARK: - « Qu'est-ce que ça sent ? »

struct WhatSmellIntent: AppIntent {
    static var title: LocalizedStringResource = "Quelle odeur ?"
    static var description = IntentDescription("Dit quelle odeur le nez électronique reconnaît en ce moment.")

    @Parameter(title: "Nez", description: "La pièce à écouter. Sinon, le nez choisi dans l'app.")
    var nose: NoseEntity?

    static var parameterSummary: some ParameterSummary { Summary("Quelle odeur dans \(\.$nose) ?") }

    func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        let snap = try await NezShared.fetch()
        guard let n = snap.noses.first(where: { $0.id == nose?.id }) ?? snap.selected else {
            return .result(dialog: "Aucun nez n'est encore branché.", view: EmptyView().eraseToAny())
        }
        return .result(dialog: "\(NezSpeech.sentence(for: n))", view: SmellSnippet(nose: n).eraseToAny())
    }
}

// MARK: - « Y a-t-il un danger ? »

struct DangerCheckIntent: AppIntent {
    static var title: LocalizedStringResource = "Y a-t-il un danger ?"
    static var description = IntentDescription("Vérifie tous les nez : fuite de gaz, fumée, produit chimique…")

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let snap = try await NezShared.fetch()
        let danger = snap.noses.filter { $0.online && $0.isDanger }
        if danger.isEmpty {
            let online = snap.noses.filter(\.online).count
            return .result(dialog: "Tout va bien : aucun danger sur vos \(online) nez en ligne.")
        }
        let list = danger.map { "« \($0.label ?? "?") » dans \($0.place)" }.joined(separator: ", ")
        return .result(dialog: "Attention ! \(list). Aérez et éloignez-vous.")
    }
}

// MARK: - « Lance la démo »

struct StartDemoIntent: AppIntent {
    static var title: LocalizedStringResource = "Lancer la démo"
    static var description = IntentDescription("Lance le scénario de 2 minutes : air propre, café, fuite de gaz.")
    static var openAppWhenRun = true

    func perform() async throws -> some IntentResult & ProvidesDialog {
        try await NezShared.startDemo()
        return .result(dialog: "C'est parti ! Démo de 2 minutes : air propre, café, puis une fuite de gaz.")
    }
}

// MARK: - Phrases reconnues par Siri

struct NezShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: WhatSmellIntent(), phrases: [
            "Qu'est-ce que ça sent avec \(.applicationName)",
            "Quelle odeur avec \(.applicationName)",
            "Demande à \(.applicationName) quelle odeur",
            "Quelle odeur dans \(\.$nose) avec \(.applicationName)",
            "Qu'est-ce que ça sent dans \(\.$nose) avec \(.applicationName)",
        ], shortTitle: "Quelle odeur ?", systemImageName: "nose")
        AppShortcut(intent: DangerCheckIntent(), phrases: [
            "Y a-t-il un danger avec \(.applicationName)",
            "Est-ce qu'il y a un danger avec \(.applicationName)",
            "Demande à \(.applicationName) s'il y a un danger",
        ], shortTitle: "Danger ?", systemImageName: "exclamationmark.triangle")
        AppShortcut(intent: StartDemoIntent(), phrases: [
            "Lance la démo de \(.applicationName)",
            "Démarre la démo de \(.applicationName)",
        ], shortTitle: "Lancer la démo", systemImageName: "play.circle")
    }
}

private extension View {
    func eraseToAny() -> AnyView { AnyView(self) }
}
