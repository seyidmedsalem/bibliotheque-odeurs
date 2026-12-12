#if os(iOS)  // la Dynamic Island n'existe que sur iPhone
import ActivityKit
import SwiftUI

/// Données de l'« activité en direct » (Dynamic Island + écran verrouillé).
/// Ce fichier est partagé par l'app (qui démarre et met à jour l'activité)
/// et par l'extension NezWidgets (qui la dessine).
struct NezActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var label: String          // « Café », « Fuite de gaz », « Odeur inconnue »…
        var icon: String           // emoji de l'odeur
        var colorHex: String       // couleur de l'odeur
        var confidence: Double     // 0 → 1
        var level: String          // none, info, warning, danger
        var place: String          // pièce ou nom de l'appareil
        var demoTitle: String?     // étape de la démo en cours, sinon nil
        var demoProgress: Double?  // 0 → 1
    }

    var title: String
}

extension NezActivityAttributes.ContentState {
    var isDanger: Bool { level == "danger" }
    var percent: String { "\(Int((confidence * 100).rounded())) %" }

    var tint: Color {
        let s = colorHex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        return Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}
#endif
