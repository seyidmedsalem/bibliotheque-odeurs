import SwiftUI

/// Petites aides d'affichage partagées (app montre, complication).
extension Color {
    /// « #8B5A2B » → couleur. Gris si la couleur est absente.
    init(nezHex hex: String?) {
        guard let hex else { self = .gray; return }
        var v: UInt64 = 0
        Scanner(string: hex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))).scanHexInt64(&v)
        self = Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

extension NezShared {
    /// 0,92 → « 92 % ».
    static func percent(_ v: Double?) -> String { v.map { "\(Int(($0 * 100).rounded())) %" } ?? "—" }
}

extension NezShared.Nose {
    var tint: Color { isDanger ? .red : Color(nezHex: colorHex) }
}
