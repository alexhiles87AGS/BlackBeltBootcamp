import SwiftUI
import WatchConnectivity

final class TimerLink: NSObject, ObservableObject, WCSessionDelegate {
    @Published var deadline = Date.distantPast
    override init() {
        super.init()
        WCSession.default.delegate = self
        WCSession.default.activate()
    }
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        self.session(session, didReceiveApplicationContext: session.receivedApplicationContext)
    }
    func session(_ session: WCSession, didReceiveApplicationContext context: [String:Any]) {
        let stamp = (context["rest"] as? Double) ?? 0
        DispatchQueue.main.async { self.deadline = Date(timeIntervalSince1970: stamp / 1000) }
    }
}
@main struct BootcampWatch: App {
    @StateObject private var link = TimerLink()
    var body: some Scene {
        WindowGroup {
            TimelineView(.periodic(from: .now, by: 1)) { tick in
                VStack {
                    Label("Bootcamp",systemImage: "timer").foregroundStyle(.pink)
                    let seconds = max(0,Int(ceil(link.deadline.timeIntervalSince(tick.date))))
                    if seconds > 0 {
                        Text("Rest")
                        Text(String(format:"%d:%02d",seconds/60,seconds%60)).font(.largeTitle.monospacedDigit())
                    } else { Text("No active rest timer").multilineTextAlignment(.center) }
                }
            }
        }
    }
}
