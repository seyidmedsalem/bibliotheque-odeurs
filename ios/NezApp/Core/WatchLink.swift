import Foundation
import WatchConnectivity

/// Côté iPhone : donne à l'Apple Watch l'adresse du serveur et le jeton de connexion.
/// Ensuite la montre interroge le serveur elle-même. Si la montre demande la connexion
/// alors que l'app iPhone est fermée, iOS réveille l'app en arrière-plan pour lui répondre.
final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()

    private var pending: [String: Any]?
    private var lastSent: Data?

    func activate() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /// À appeler quand la connexion change (connexion, déconnexion, autre nez suivi).
    func send(_ connection: NezShared.Connection?) {
        let data = connection.flatMap { try? JSONEncoder().encode($0) }
        guard data != lastSent || pending != nil else { return }
        let context: [String: Any] = data.map { ["connection": $0] } ?? ["loggedOut": Date().timeIntervalSince1970]
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated else { pending = context; return }
        guard session.isPaired, session.isWatchAppInstalled else { return }
        do {
            try session.updateApplicationContext(context)
            lastSent = data
            pending = nil
        } catch {
            pending = context
        }
    }

    // MARK: WCSessionDelegate

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        guard state == .activated else { return }
        // Renvoie la connexion connue (au cas où la montre vient d'installer l'app).
        DispatchQueue.main.async {
            self.pending = nil
            self.lastSent = nil
            self.send(NezShared.connection)
        }
    }

    /// La montre demande la connexion (par exemple au premier lancement).
    func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        if let data = NezShared.connection.flatMap({ try? JSONEncoder().encode($0) }) {
            replyHandler(["connection": data])
        } else {
            replyHandler(["loggedOut": Date().timeIntervalSince1970])
        }
    }

    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }  // changement de montre
}
