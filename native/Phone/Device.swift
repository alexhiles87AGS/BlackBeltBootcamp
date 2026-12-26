import SwiftUI
import LocalAuthentication
import ActivityKit
import WebKit
import UserNotifications

@MainActor final class Device: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    static weak var current: Device?
    weak var web: WKWebView?
    var optedIn = false
    var pending:String?
    var account:String?
    var outdoorRequest = [String:Any]()
    var allowSteps = false
    var liveTask: Task<Void,Never>?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Self.current = self
        UNUserNotificationCenter.current().delegate = self
        return true
    }
    func send(_ detail: [String:Any]) {
        guard web?.url?.host == "blackbeltbootcamp.netlify.app", web?.url?.scheme == "https" else { return }
        web?.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('phone51',{detail:data}))", arguments: ["data": detail], in: nil, in: .page, completionHandler: nil)
    }
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken token: Data) {
        if optedIn { send(["token": token.map { String(format:"%02x",$0) }.joined()]) }
    }
    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        send(["error":"Registration failed. Check the network and retry."])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner,.list] }
    func handle(_ p:[String:Any], view:WKWebView?) {
        web = view
        home(p)
        if p["settings"] != nil { send(["locked":UserDefaults.standard.bool(forKey:"locked")]) }
        if let enabled = p["lock"] as? Bool {
            Task {
                guard (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication,localizedReason:"Change your Bootcamp app lock")) == true else {
                    send(["error":"Could not verify your identity. App lock unchanged."]); return
                }
                UserDefaults.standard.set(enabled,forKey:"locked")
                send(["locked":enabled])
            }
        }
        if let enabled = p["alerts"] as? Bool {
            optedIn = enabled
            if enabled {
                Task {
                    guard (try? await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound])) == true else {
                        send(["error":"Allow notifications in iPhone Settings first."]); return
                    }
                    if optedIn { UIApplication.shared.registerForRemoteNotifications() }
                }
            } else { UIApplication.shared.unregisterForRemoteNotifications() }
        }
        if p["logout"] != nil { optedIn = false; UIApplication.shared.unregisterForRemoteNotifications() }
        if p["logout"] != nil || p["endLive"] != nil || p["live"] != nil {
            let prior = liveTask
            liveTask = Task {
                await prior?.value
                let id = p["live"] as? String
                for a in Activity<SessionAttributes>.activities where a.attributes.session != id {
                    await a.end(nil,dismissalPolicy:.immediate)
                }
                guard let id, let done = p["done"] as? Int, let total = p["total"] as? Int, total > 0 else { return }
                guard ActivityAuthorizationInfo().areActivitiesEnabled else { send(["error":"Enable Live Activities in Settings."]);return }
                let deadline = Date(timeIntervalSince1970:(p["deadline"] as? Double ?? 0)/1000)
                let state = SessionAttributes.ContentState(done:done,total:total,until:deadline > .now ? deadline : nil,paused:p["paused"] as? Int ?? 0)
                let content = ActivityContent(state:state,staleDate:Date.now.addingTimeInterval(7200))
                if let a = Activity<SessionAttributes>.activities.first(where:{$0.attributes.session == id}) {
                    await a.update(content)
                } else {
                    do { _ = try Activity.request(attributes:SessionAttributes(session:id),content:content,pushType:nil) }
                    catch { send(["error":"Could not show Lock Screen progress."]) }
                }
            }
        }
    }
}

struct ProtectedTraining: View {
    @Environment(\.scenePhase) private var phase
    @AppStorage("locked") private var enabled = false
    @State private var unlocked = false
    @State private var busy = false
    @State private var attempted = false
    @State private var runner:String?
    @State private var epoch = 0
    @State private var loaded = false
    private func unlock() {
        guard enabled,!busy,!unlocked,phase == .active else {return}
        busy = true
        attempted = true
        let request = epoch
        Task { @MainActor in
            let success = (try? await LAContext().evaluatePolicy(.deviceOwnerAuthentication,localizedReason:"Unlock your training session")) == true
            guard request == epoch else { return }
            if success && phase != .background { unlocked = true;loaded = true }
            busy = false
        }
    }
    var body: some View {
        let covered = enabled && (!unlocked || phase != .active)
        ZStack {
            if loaded || !enabled { TrainingView().disabled(covered).accessibilityHidden(covered) }
            if let owner = runner {
                RunScreen(owner:owner) { runner = nil }.id(owner).disabled(covered).accessibilityHidden(covered)
            }
            if covered {
                Color.black.ignoresSafeArea()
                if attempted && !busy && !unlocked && phase == .active {
                    Button(action:unlock) { Label("Try again",systemImage:"faceid") }
                    .buttonStyle(.borderedProminent).tint(.pink)
                } else { ProgressView().tint(.white) }
            }
        }.onOpenURL { Device.current?.shortcut($0) }
        .onReceive(NotificationCenter.default.publisher(for:.runner53)) { runner = $0.object as? String }
        .onChange(of:phase,initial:true) { _,value in
            if !enabled {loaded = true}
            if value == .background { epoch += 1; busy = false; unlocked = false;attempted = false }
            if value == .active { Device.current?.deliver(); if !attempted { unlock() } }
        }.onChange(of:enabled) { _,_ in unlocked = phase != .background;loaded = true }
    }
}
