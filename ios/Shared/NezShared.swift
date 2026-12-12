import Foundation
import Security

/// Données partagées entre l'app, le widget et Siri, rangées dans un trousseau (Keychain) partagé :
/// contrairement aux « App Groups », il marche aussi avec un compte Apple gratuit. L'app y écrit l'adresse du serveur, le jeton et le nez suivi ;
/// le widget et Siri s'en servent pour demander la dernière odeur au serveur.
enum NezShared {
    /// « ÉQUIPE.com.seyidcheikh.nez.shared », lu dans Info.plist (le préfixe d'équipe y est mis à la compilation).
    static var keychainGroup: String? {
        let v = Bundle.main.object(forInfoDictionaryKey: "NezKeychainGroup") as? String
        return (v?.isEmpty ?? true) || v!.contains("$(") ? nil : v
    }

    private static func query(_ key: String) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: "nez.shared",
                                kSecAttrAccount as String: key]
        if let keychainGroup { q[kSecAttrAccessGroup as String] = keychainGroup }
        return q
    }

    static func read(_ key: String) -> Data? {
        var q = query(key)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        return SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess ? out as? Data : nil
    }

    static func write(_ key: String, _ data: Data?) {
        let q = query(key)
        guard let data else { SecItemDelete(q as CFDictionary); return }
        // Lisible même téléphone verrouillé (après le 1er déverrouillage), pour le widget.
        let attrs: [String: Any] = [kSecValueData as String: data,
                                    kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock]
        if SecItemUpdate(q as CFDictionary, attrs as CFDictionary) == errSecItemNotFound {
            SecItemAdd(q.merging(attrs) { $1 } as CFDictionary, nil)
        }
    }

    // MARK: Connexion

    struct Connection: Codable {
        var server: String
        var token: String
        var deviceId: String?
    }

    static var connection: Connection? {
        get { read("connection").flatMap { try? JSONDecoder().decode(Connection.self, from: $0) } }
        set { write("connection", newValue.flatMap { try? JSONEncoder().encode($0) }) }
    }

    // MARK: Dernier état connu (affiché si le serveur ne répond pas)

    struct Nose: Codable, Hashable, Identifiable {
        var id: String
        var name: String
        var room: String?
        var online: Bool
        var label: String?
        var icon: String?
        var colorHex: String?
        var confidence: Double?
        var level: String?
        var ts: Date?

        var place: String { room ?? name }
        var isDanger: Bool { level == "danger" }
    }

    struct Snapshot: Codable {
        var noses: [Nose]
        var selectedId: String?
        var fetchedAt: Date

        var selected: Nose? { noses.first { $0.id == selectedId } ?? noses.first }
    }

    static var snapshot: Snapshot? {
        get { read("snapshot").flatMap { try? JSONDecoder().decode(Snapshot.self, from: $0) } }
        set { write("snapshot", newValue.flatMap { try? JSONEncoder().encode($0) }) }
    }

    // MARK: Lecture sur le serveur

    enum FetchError: LocalizedError {
        case notConnected, server(String)
        var errorDescription: String? {
            switch self {
            case .notConnected: return "Ouvrez l'app Nez et connectez-vous d'abord."
            case .server(let m): return m
            }
        }
    }

    /// Demande au serveur la liste des nez et leur dernière odeur.
    static func fetch(timeout: TimeInterval = 8) async throws -> Snapshot {
        guard let c = connection, let base = URL(string: c.server) else { throw FetchError.notConnected }
        struct DeviceDTO: Decodable { let id: String; let name: String; let room: String?; let online: Bool }
        struct PredictionDTO: Decodable {
            let deviceId: String; let label: String; let icon: String; let color: String
            let confidence: Double; let alertLevel: String; let ts: String
        }
        let devices: [DeviceDTO] = try await get(base.appendingPathComponent("api/devices"), token: c.token, timeout: timeout)
        let preds: [PredictionDTO] = try await get(base.appendingPathComponent("api/predictions/latest"), token: c.token, timeout: timeout)
        let byDevice = Dictionary(preds.map { ($0.deviceId, $0) }, uniquingKeysWith: { a, _ in a })
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let noses = devices.map { d -> Nose in
            let p = byDevice[d.id]
            return Nose(id: d.id, name: d.name, room: d.room, online: d.online, label: p?.label, icon: p?.icon,
                        colorHex: p?.color, confidence: p?.confidence, level: p?.alertLevel,
                        ts: p.flatMap { parseDate($0.ts, iso) })
        }
        let snap = Snapshot(noses: noses, selectedId: c.deviceId, fetchedAt: Date())
        snapshot = snap
        return snap
    }

    /// Lance la démo de 2 minutes sur le serveur.
    static func startDemo() async throws {
        guard let c = connection, let base = URL(string: c.server) else { throw FetchError.notConnected }
        var req = URLRequest(url: base.appendingPathComponent("api/demo/start"), timeoutInterval: 8)
        req.httpMethod = "POST"
        req.setValue("Bearer \(c.token)", forHTTPHeaderField: "Authorization")
        let (_, resp) = try await URLSession.shared.data(for: req)
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw FetchError.server("Le serveur a refusé de lancer la démo.") }
    }

    /// « 2026-12-12T15:27:46.716803+00:00 » : on garde 3 chiffres après la seconde.
    private static func parseDate(_ raw: String, _ iso: ISO8601DateFormatter) -> Date? {
        let trimmed = raw.replacingOccurrences(of: #"(\.\d{3})\d+"#, with: "$1", options: .regularExpression)
        return iso.date(from: trimmed) ?? ISO8601DateFormatter().date(from: raw)
    }

    private static func get<T: Decodable>(_ url: URL, token: String, timeout: TimeInterval) async throws -> T {
        var req = URLRequest(url: url, timeoutInterval: timeout)
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let data: Data
        let resp: URLResponse
        do { (data, resp) = try await URLSession.shared.data(for: req) }
        catch { throw FetchError.server("Le serveur du nez ne répond pas (même Wi-Fi ?).") }
        let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if code == 401 { throw FetchError.notConnected }
        guard code == 200 else { throw FetchError.server("Le serveur a répondu avec une erreur (\(code)).") }
        let dec = JSONDecoder()
        dec.keyDecodingStrategy = .convertFromSnakeCase
        return try dec.decode(T.self, from: data)
    }
}
