import Foundation
import Observation
import UserNotifications
import WatchKit
import WidgetKit

/// État de l'app montre : lit le serveur toutes les 3 secondes quand l'app est à l'écran,
/// fait vibrer le poignet si un nez passe en danger, et vérifie de temps en temps en arrière-plan.
@MainActor @Observable
final class WatchModel {
    static let shared = WatchModel()
    static let refreshTaskId = "nez.refresh"

    var snapshot: NezShared.Snapshot? = NezShared.snapshot
    var connected = NezShared.connection != nil
    var problem: String?
    var page: String?                       // nez affiché (page de la montre)
    var alertNose: NezShared.Nose?          // fenêtre rouge « danger »
    var demoMessage: String?
    var demoBusy = false

    private var loop: Task<Void, Never>?
    private var jumpToDemo = false
    private var lastComplicationKey = ""

    /// Nez dans un ordre fixe (en ligne d'abord, puis par pièce) : les pages ne bougent pas pendant qu'on les regarde.
    var orderedNoses: [NezShared.Nose] {
        guard let snap = snapshot else { return [] }
        return snap.noses.sorted { a, b in
            if a.online != b.online { return a.online }
            return a.place.localizedCompare(b.place) == .orderedAscending
        }
    }

    // MARK: Lecture en direct

    func startLive() {
        guard loop == nil else { return }
        loop = Task {
            while !Task.isCancelled {
                await refresh()
                try? await Task.sleep(for: .seconds(3))
            }
        }
    }

    func stopLive() {
        loop?.cancel()
        loop = nil
        Self.scheduleBackgroundRefresh()
    }

    func refresh() async {
        connected = NezShared.connection != nil
        // Pas encore de connexion : on la redemande à l'iPhone (toutes les 3 s tant que l'app est ouverte).
        guard connected else { WatchConnector.shared.askPhone(); return }
        do {
            let snap = try await NezShared.fetch(timeout: 6)
            snapshot = snap
            problem = nil
            if jumpToDemo, let demoNose = snap.noses.first(where: Self.isDemo) {
                page = demoNose.id
                jumpToDemo = false
            } else if page != "actions", page == nil || !snap.noses.contains(where: { $0.id == page }) {
                // Au départ : le nez suivi sur l'iPhone.
                page = snap.noses.first(where: { $0.id == snap.selectedId && $0.online })?.id ?? orderedNoses.first?.id
            }
            if let nose = Self.newDangers(in: snap).first {
                alertNose = nose
                WKInterfaceDevice.current().play(.notification)
            }
            reloadComplicationIfNeeded(snap)
        } catch NezShared.FetchError.notConnected {
            connected = NezShared.connection != nil
            problem = "Reconnectez-vous dans l'app Nez de l'iPhone."
            WatchConnector.shared.askPhone()  // jeton expiré (7 jours) : l'iPhone a peut-être le nouveau
        } catch {
            problem = error.localizedDescription
        }
    }

    /// Le cadran n'est redessiné que si l'odeur affichée change (iOS limite le nombre de rafraîchissements).
    private func reloadComplicationIfNeeded(_ snap: NezShared.Snapshot) {
        let n = snap.selected
        let key = "\(n?.id ?? "")|\(n?.label ?? "")|\(n?.level ?? "")|\(Int(((n?.confidence ?? 0) * 10).rounded()))"
        guard key != lastComplicationKey else { return }
        lastComplicationKey = key
        WidgetCenter.shared.reloadAllTimelines()
    }

    // MARK: Démo

    func startDemo() async {
        demoBusy = true
        defer { demoBusy = false }
        do {
            try await NezShared.startDemo()
            demoMessage = "Démo lancée : café, puis fuite de gaz."
            WKInterfaceDevice.current().play(.start)
            jumpToDemo = true  // on affiche le nez de démonstration dès la prochaine lecture
            await refresh()
        } catch {
            demoMessage = error.localizedDescription
            WKInterfaceDevice.current().play(.failure)
        }
    }

    nonisolated static func isDemo(_ nose: NezShared.Nose) -> Bool {
        nose.id.contains("demo") || nose.name.localizedCaseInsensitiveContains("démo")
    }

    // MARK: Danger

    /// Nez qui viennent de passer en danger depuis la dernière lecture (gardé entre deux lancements).
    nonisolated static func newDangers(in snap: NezShared.Snapshot) -> [NezShared.Nose] {
        let key = "nez.dangerIds"
        let before = Set(UserDefaults.standard.stringArray(forKey: key) ?? [])
        let now = snap.noses.filter { $0.isDanger && $0.online }
        UserDefaults.standard.set(now.map(\.id), forKey: key)
        return now.filter { !before.contains($0.id) }
    }

    nonisolated static func requestNotifications() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }

    nonisolated static func notify(_ nose: NezShared.Nose) async {
        let content = UNMutableNotificationContent()
        content.title = "\(nose.icon ?? "⚠️") \(nose.label ?? "Danger") · \(nose.place)"
        content.body = "Aérez et coupez l'arrivée de gaz. Confiance \(NezShared.percent(nose.confidence))."
        content.sound = .default
        let request = UNNotificationRequest(identifier: "danger-\(nose.id)", content: content, trigger: nil)
        try? await UNUserNotificationCenter.current().add(request)
    }

    // MARK: Arrière-plan

    /// Demande à watchOS de réveiller l'app dans environ 15 minutes (watchOS choisit le moment exact).
    nonisolated static func scheduleBackgroundRefresh() {
        WKApplication.shared().scheduleBackgroundRefresh(
            withPreferredDate: Date().addingTimeInterval(15 * 60),
            userInfo: refreshTaskId as NSString
        ) { _ in }
    }

    /// Réveil en arrière-plan : lecture du serveur, notification si danger, mise à jour du cadran.
    nonisolated static func backgroundCheck() async {
        defer { scheduleBackgroundRefresh() }
        guard let snap = try? await NezShared.fetch(timeout: 10) else { return }
        for nose in newDangers(in: snap) { await notify(nose) }
        WidgetCenter.shared.reloadAllTimelines()
    }
}
