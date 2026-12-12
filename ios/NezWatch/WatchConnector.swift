import Foundation
import WatchConnectivity
import WidgetKit

/// Côté montre : reçoit de l'iPhone l'adresse du serveur et le jeton, et les range dans le trousseau
/// partagé avec la complication du cadran.
final class WatchConnector: NSObject, WCSessionDelegate {
    static let shared = WatchConnector()

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// Demande la connexion à l'iPhone (il doit être à portée ; l'app iPhone est réveillée si besoin).
    func askPhone() {
        let session = WCSession.default
        guard session.activationState == .activated, session.isReachable else { return }
        session.sendMessage(["want": "connection"], replyHandler: { [weak self] reply in
            self?.apply(reply)
        }, errorHandler: nil)
    }

    private func apply(_ context: [String: Any]) {
        if let data = context["connection"] as? Data,
           let connection = try? JSONDecoder().decode(NezShared.Connection.self, from: data) {
            NezShared.connection = connection
        } else if context["loggedOut"] != nil {
            NezShared.connection = nil
            NezShared.snapshot = nil
        } else {
            return
        }
        WidgetCenter.shared.reloadAllTimelines()
        Task { @MainActor in
            let model = WatchModel.shared
            model.connected = NezShared.connection != nil
            if model.connected { await model.refresh() } else { model.snapshot = nil }
        }
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        guard state == .activated else { return }
        if !session.receivedApplicationContext.isEmpty {
            apply(session.receivedApplicationContext)
        } else if NezShared.connection == nil {
            askPhone()
        }
    }

    func session(_ session: WCSession, didReceiveApplicationContext context: [String: Any]) {
        apply(context)
    }

    func sessionReachabilityDidChange(_ session: WCSession) {
        if session.isReachable, NezShared.connection == nil { askPhone() }
    }
}
