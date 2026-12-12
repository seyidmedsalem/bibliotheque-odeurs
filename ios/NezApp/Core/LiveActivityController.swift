import ActivityKit
import Foundation

/// Démarre, met à jour et arrête l'activité en direct (Dynamic Island + écran verrouillé).
///
/// Limite honnête : sans serveur de notifications Apple (compte développeur payant), l'activité
/// est mise à jour par l'app elle-même. Elle reste affichée quand on quitte l'app, mais elle
/// n'est plus rafraîchie une fois que iOS met l'app en pause (environ 30 s après).
@MainActor
final class LiveActivityController {
    private var activity: Activity<NezActivityAttributes>?
    private var lastState: NezActivityAttributes.ContentState?
    private var lastSent = Date.distantPast

    var enabled: Bool = UserDefaults.standard.object(forKey: "liveActivity") as? Bool ?? true {
        didSet {
            UserDefaults.standard.set(enabled, forKey: "liveActivity")
            if !enabled { end() }
        }
    }

    init() {
        activity = Activity<NezActivityAttributes>.activities.first  // reprend celle d'un lancement précédent
    }

    func show(_ state: NezActivityAttributes.ContentState) {
        guard enabled, ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        // Pas plus d'une mise à jour par seconde, et seulement si quelque chose a changé de façon visible.
        let important = state.label != lastState?.label || state.level != lastState?.level
            || state.demoTitle != lastState?.demoTitle
        if !important {
            guard Date().timeIntervalSince(lastSent) >= 1 else { return }
            if let last = lastState, abs(last.confidence - state.confidence) < 0.02,
               abs((last.demoProgress ?? 0) - (state.demoProgress ?? 0)) < 0.02 { return }
        }
        lastState = state
        lastSent = Date()
        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(5 * 60),
                                      relevanceScore: state.isDanger ? 100 : 50)
        if let activity, activity.activityState == .active {
            Task { await activity.update(content) }
        } else {
            activity = try? Activity.request(attributes: NezActivityAttributes(title: "Nez"), content: content, pushType: nil)
        }
    }

    func end() {
        let all = Activity<NezActivityAttributes>.activities
        Task { for a in all { await a.end(nil, dismissalPolicy: .immediate) } }
        activity = nil
        lastState = nil
    }
}
