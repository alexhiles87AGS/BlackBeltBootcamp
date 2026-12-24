import SwiftUI
import WatchConnectivity
import HealthKit

final class TimerLink: NSObject, ObservableObject, WCSessionDelegate, HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    // All mutable state and SwiftUI updates run on the main queue.
    @Published var deadline = Date.distantPast
    @Published var offered = ""
    @Published var active = false
    @Published var busy = false
    @Published var message = ""
    @Published var bpm = 0
    @Published var energy = 0
    @Published var measured = Date.distantPast
    private var expiry = Date.distantPast
    private var running = ""
    private let health = HKHealthStore()
    private var workout: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    override init() {
        super.init()
        WCSession.default.delegate = self
        WCSession.default.activate()
    }
    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        self.session(session, didReceiveApplicationContext: session.receivedApplicationContext)
    }
    func session(_ session: WCSession, didReceiveApplicationContext context: [String:Any]) {
        let rest = context["rest"] as? Double ?? 0
        let expires = Date(timeIntervalSince1970:context["expires"] as? Double ?? 0)
        let key = context["key"] as? String ?? ""
        DispatchQueue.main.async {
            self.deadline = Date(timeIntervalSince1970:rest/1000)
            self.expiry = expires
            self.offered = expires > Date() ? key : ""
            if self.running != self.offered && self.active { self.stop() }
        }
    }
    func available(_ now:Date) -> Bool { !offered.isEmpty && expiry > now }
    private func transmit(_ data:[String:Any]) {
        guard WCSession.default.isReachable, !running.isEmpty else { return }
        var packet = data
        packet["key"] = running
        if packet["at"] == nil { packet["at"] = Date().timeIntervalSince1970*1000 }
        WCSession.default.sendMessage(packet,replyHandler:nil,errorHandler:nil)
    }
    func start() {
        guard available(Date()), !busy, !active else { return }
        let key = offered
        busy = true
        message = "Checking Health access…"
        let read:Set<HKObjectType> = [HKQuantityType(.heartRate),HKQuantityType(.activeEnergyBurned)]
        health.requestAuthorization(toShare:[HKObjectType.workoutType()],read:read) { ok,_ in
            DispatchQueue.main.async {
                guard ok, self.offered == key, self.available(Date()),
                      self.health.authorizationStatus(for:HKObjectType.workoutType()) == .sharingAuthorized else {
                    self.busy = false
                    self.message = "Check Health permissions and the phone session."
                    return
                }
                do {
                    let config = HKWorkoutConfiguration()
                    config.activityType = .traditionalStrengthTraining
                    config.locationType = .indoor
                    let session = try HKWorkoutSession(healthStore:self.health,configuration:config)
                    let builder = session.associatedWorkoutBuilder()
                    builder.dataSource = HKLiveWorkoutDataSource(healthStore:self.health,workoutConfiguration:config)
                    session.delegate = self
                    builder.delegate = self
                    self.running = key
                    self.workout = session
                    self.builder = builder
                    self.bpm = 0
                    self.energy = 0
                    self.measured = .distantPast
                    self.message = "Recording"
                    let now = Date()
                    session.startActivity(with:now)
                    builder.beginCollection(withStart:now) { success,_ in
                        DispatchQueue.main.async {
                            guard self.workout === session else { return }
                            self.busy = false
                            if !success { self.failed();return }
                            self.active = true
                            self.transmit(["status":"Recording on Watch"])
                            if self.offered != key { self.stop() }
                        }
                    }
                } catch { self.busy = false; self.message = "Cannot start workout." }
            }
        }
    }
    func stop() {
        guard active, !busy, let workout else { return }
        busy = true
        message = "Saving…"
        workout.end()
    }
    private func failed() {
        let old = workout
        workout = nil
        old?.end()
        builder?.discardWorkout()
        complete(false)
    }
    private func complete(_ ok:Bool) {
        message = ok ? "Saved to Health" : "Workout not saved"
        transmit(["status":message])
        if offered == running { offered = "" }
        running = ""
        builder = nil
        workout = nil
        active = false
        busy = false
    }
    func workoutSession(_ session:HKWorkoutSession, didChangeTo state:HKWorkoutSessionState,
                        from previous:HKWorkoutSessionState, date:Date) {
        guard state == .ended else { return }
        DispatchQueue.main.async {
            guard session === self.workout, let builder = self.builder else { return }
            self.busy = true
            builder.endCollection(withEnd:date) { success,_ in
                guard success else {
                    DispatchQueue.main.async { if session === self.workout { self.failed() } }
                    return
                }
                builder.finishWorkout { saved,_ in
                    DispatchQueue.main.async { if session === self.workout { self.complete(saved != nil) } }
                }
            }
        }
    }
    func workoutSession(_ session:HKWorkoutSession, didFailWithError error:Error) {
        DispatchQueue.main.async { if session === self.workout { self.failed() } }
    }
    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
    func workoutBuilder(_ workoutBuilder:HKLiveWorkoutBuilder, didCollectDataOf types:Set<HKSampleType>) {
        DispatchQueue.main.async {
            guard self.builder === workoutBuilder else { return }
            if Date() > self.expiry { self.stop();return }
            var packet:[String:Any] = [:]
            let pulse = HKQuantityType(.heartRate)
            let calories = HKQuantityType(.activeEnergyBurned)
            if types.contains(pulse), let stats = workoutBuilder.statistics(for:pulse),
               let sample = stats.mostRecentQuantity() {
                self.bpm = Int(sample.doubleValue(for:HKUnit.count().unitDivided(by:.minute())).rounded())
                self.measured = stats.mostRecentQuantityDateInterval()?.end ?? Date()
                packet["hr"] = self.bpm
                packet["at"] = self.measured.timeIntervalSince1970*1000
            }
            if let sum = workoutBuilder.statistics(for:calories)?.sumQuantity() {
                let amount = sum.doubleValue(for:.kilocalorie())
                self.energy = Int(amount)
                packet["kcal"] = amount
            }
            if !packet.isEmpty { self.transmit(packet) }
        }
    }
}
@main struct BootcampWatch: App {
    @StateObject private var link = TimerLink()
    var body: some Scene {
        WindowGroup {
            TimelineView(.periodic(from:.now,by:1)) { tick in
                ScrollView {
                    VStack(spacing:6) {
                        Label("BlackBelt",systemImage:"heart.fill").foregroundStyle(Color(red:1,green:0.38,blue:0.54)).fontWidth(.condensed)
                        let seconds = max(0,Int(ceil(link.deadline.timeIntervalSince(tick.date))))
                        if seconds > 0 {
                            Text(String(format:"Rest %d:%02d",seconds/60,seconds%60)).monospacedDigit()
                        }
                        if link.active {
                            Text(tick.date.timeIntervalSince(link.measured) < 15 ? "\(link.bpm) bpm" : "— bpm")
                                .font(.title2.monospacedDigit())
                            Text("\(link.energy) active kcal")
                            Button("End & save") { link.stop() }.disabled(link.busy)
                        } else if link.available(tick.date) {
                            Button("Start strength") { link.start() }.disabled(link.busy)
                            Text("Saves to Apple Health when you stop or leave the phone workout.").font(.caption2)
                        } else if seconds == 0 && link.message.isEmpty {
                            Text("Start live tracking in your iPhone workout.").font(.caption)
                        }
                        if !link.message.isEmpty { Text(link.message).font(.caption2) }
                    }
                }
            }
        }
    }
}
