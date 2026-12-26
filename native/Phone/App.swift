import SwiftUI
import WebKit
import HealthKit
import MediaPlayer
import WatchConnectivity

@main struct Bootcamp: App {
    @UIApplicationDelegateAdaptor(Device.self) var device
    var body: some Scene { WindowGroup { ProtectedTraining() } }
}

private let host = "blackbeltbootcamp.netlify.app"
struct TrainingView: UIViewRepresentable {
    func makeCoordinator() -> Bridge { Bridge() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.userContentController.addUserScript(WKUserScript(source: "window.bootcamp52 = true;window.bootcamp53 = true;window.outdoors54 = true;window.outdoors56 = true", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(context.coordinator, name: "bootcamp")
        config.userContentController.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "bootcampMusic")
        let view = WKWebView(frame: .zero, configuration: config)
        view.uiDelegate = context.coordinator
        view.navigationDelegate = context.coordinator
        view.load(URLRequest(url: URL(string: "https://"+host+"/")!))
        return view
    }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

@MainActor final class Bridge: NSObject, WKNavigationDelegate, WKScriptMessageHandler, WCSessionDelegate {
    private let health = HKHealthStore()
    private let sensors = Sensors()
    private var writing = false
    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }
    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        Task { @MainActor in self.sensors.publish() }
    }
    nonisolated func sessionDidBecomeInactive(_ session: WCSession) {}
    nonisolated func sessionDidDeactivate(_ session: WCSession) { session.activate() }
    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String:Any]) {
        guard let key = message["key"] as? String, let time = message["at"] as? Double else { return }
        let hr = message["hr"] as? Double, kcal = message["kcal"] as? Double
        let status = message["status"] as? String
        Task { @MainActor in self.sensors.fromWatch(key, time, hr, kcal, status) }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        guard let url = action.request.url, url.scheme == "https" else { decisionHandler(.cancel); return }
        if url.host == host { decisionHandler(.allow); return }
        if action.navigationType == .linkActivated { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.securityOrigin.host == host,
              message.frameInfo.securityOrigin.protocol == "https",
              let payload = message.body as? [String:Any] else { return }
        Device.current?.handle(payload,view:message.webView)
        if let view = message.webView { sensors.handle(payload, view) }
        guard let raw = payload["workout"] as? String, let id = UUID(uuidString: raw),
              let ms = payload["start"] as? Double, let finish = payload["finish"] as? Double,
              finish > ms, finish-ms <= 21600000, finish <= Date().timeIntervalSince1970*1000+1000,
              let view = message.webView, !writing else { return }
        let start = Date(timeIntervalSince1970: ms/1000)
        let end = Date(timeIntervalSince1970: finish/1000)
        let confirm = UIAlertController(title: "Export to Apple Health?", message: "Log a training session of \(Int(end.timeIntervalSince(start)/60)) minutes, including pauses.", preferredStyle: .alert)
        confirm.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        confirm.addAction(UIAlertAction(title: "Save", style: .default) { [weak self] _ in
            guard let self, !self.writing else { return }
            self.writing = true
            Task { @MainActor in
                defer { self.writing = false }
                do {
                    try await self.health.requestAuthorization(toShare: [HKObjectType.workoutType()], read: [])
                    let config = HKWorkoutConfiguration()
                    config.activityType = .other
                    let builder = HKWorkoutBuilder(healthStore: self.health, configuration: config, device: nil)
                    try await builder.beginCollection(at: start)
                    try await builder.addMetadata([HKMetadataKeySyncIdentifier: id.uuidString, HKMetadataKeySyncVersion: 1])
                    try await builder.endCollection(at: end)
                    _ = try await builder.finishWorkout()
                    _ = try? await view.evaluateJavaScript("window.dispatchEvent(new Event('healthSaved'))")
                } catch {
                    _ = try? await view.evaluateJavaScript("window.dispatchEvent(new Event('healthFailed'))")
                }
            }
        })
        view.window?.rootViewController?.present(confirm, animated: true)
    }
}

extension Bridge: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.name == "bootcampMusic", message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.host == host,
              message.frameInfo.securityOrigin.protocol == "https",
              let command = message.body as? String else { replyHandler(nil, "Invalid request"); return }
        if command == "connect" {
            MPMediaLibrary.requestAuthorization { status in
                DispatchQueue.main.async {
                    if status == .authorized { replyHandler(true, nil) }
                    else { replyHandler(nil, "Allow Media & Apple Music access in Settings.") }
                }
            }
            return
        }
        guard MPMediaLibrary.authorizationStatus() == .authorized else {
            replyHandler(nil, "Allow Media & Apple Music access in Settings."); return
        }
        let player = MPMusicPlayerController.systemMusicPlayer
        guard let item = player.nowPlayingItem else { replyHandler(NSNull(), nil); return }
        switch command {
        case "play": player.play()
        case "pause": player.pause()
        case "next": player.skipToNextItem()
        case "previous": player.skipToPreviousItem()
        case "state": break
        default: replyHandler(nil, "Unknown command"); return
        }
        replyHandler(["title": item.title ?? "Apple Music", "artist": item.artist ?? "",
                      "playing": player.playbackState == .playing] as [String: Any], nil)
    }
}

extension Bridge: WKUIDelegate {
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard frame.isMainFrame, let vc = webView.window?.rootViewController, vc.presentedViewController == nil else {completionHandler(false);return}
        let alert = UIAlertController(title:"BlackBelt",message:message,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:"Cancel",style:.cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title:"Continue",style:.default) { _ in completionHandler(true) })
        vc.present(alert,animated:true)
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        guard frame.isMainFrame, let vc = webView.window?.rootViewController, vc.presentedViewController == nil else {completionHandler();return}
        let alert = UIAlertController(title:"BlackBelt",message:message,preferredStyle:.alert)
        alert.addAction(UIAlertAction(title:"OK",style:.default) { _ in completionHandler() })
        vc.present(alert,animated:true)
    }
}
