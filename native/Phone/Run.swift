import SwiftUI
import CoreLocation
import MapKit
import HealthKit
import AVFoundation
import Charts
import UniformTypeIdentifiers

private let wine = Color(red:0.58,green:0.04,blue:0.175)
private func clock(_ seconds:Double) -> String {
    let n = max(0,Int(seconds.rounded()))
    return String(format:"%d:%02d",n/60,n%60)
}
private func distance(_ metres:Double) -> String { String(format:"%.2f km",metres/1000) }
private func paceText(_ seconds:Double?) -> String { seconds.map { clock($0)+" /km" } ?? "–" }
enum OutdoorKind:String, Codable, CaseIterable {
    case run = "Run", walk = "Walk", golf = "Golf"
    var icon:String { switch self { case .run:return "figure.run"; case .walk:return "figure.walk"; case .golf:return "figure.golf" } }
}

struct OutdoorStats: Codable {
    var kind:OutdoorKind
    var maxHR:Int
    var riding = false
    var buggy = 0.0
    var ridingTime = 0.0
    var zoneTime = Array(repeating:0.0,count:5)
    var beats = 0
    var readings = 0
    var peak = 0
    var markers = [[Double]]()
    var average:Int? { readings > 0 ? Int((Double(beats)/Double(readings)).rounded()) : nil }
    func zone(_ bpm:Int) -> Int { min(4,max(0,bpm*10/maxHR-5)) }
    mutating func record(_ bpm:Int, previous:Int?, interval:Double) {
        if let previous, interval > 0, interval <= 10 {
            zoneTime[zone(previous)] += interval
        }
        readings += 1; beats += bpm; peak = max(peak,bpm)
    }
}
struct RunRecord: Codable, Identifiable {
    var id = UUID()
    var date = Date()
    var seconds = 0.0
    var metres = 0.0
    var splits = [Double]()
    var tracks = [[[Double]]]()
    // Missing on pre-upgrade records, which were all runs.
    var stats:OutdoorStats?
    var end:Date?
    var energy:Int?
    var steps:Int?
    var gain:Double?
    var moving:Double?
    var pulseLog:[[Double]]?
    var plan:String?
    var mile:Double?
    var title:String?
    var notes:String?
    var holes:Int?
    var intervals:[Double]?
    var breaks:[Double]?
    var validBackup:Bool {
        if seconds <= 0 || seconds > 1000000 || metres <= 0 || metres > 10000000 {return false}
        if let stats {
            if stats.zoneTime.count != 5 || stats.maxHR < 1 || stats.maxHR > 300 {return false}
            if stats.beats < 0 || stats.beats > 1000000000 || stats.readings < 0 {return false}
            if stats.ridingTime < 0 || stats.ridingTime > 1000000 || stats.buggy < 0 {return false}
            if !stats.zoneTime.allSatisfy({$0 >= 0 && $0 <= 1000000}) {return false}
        }
        if !splits.allSatisfy({$0 >= 0 && $0 <= 1000000}) {return false}
        if let pulseLog,!pulseLog.allSatisfy({$0.count == 2}) {return false}
        let markers:[[Double]] = stats?.markers ?? []
        for p in tracks.flatMap({$0}) + markers {
            if p.count != 2 || abs(p[0]) > 90 || abs(p[1]) > 180 {return false}
        }
        return abs(date.timeIntervalSinceNow)<3.2e9
    }
    var line:String {
        let energyText = energy.map{String($0)} ?? "—"
        let heart = stats?.average
        let heartText = heart.map{String($0)} ?? "—"
        return "\(clock(seconds)) · \(energyText) kcal · \(heartText) bpm"
    }
    var kind:OutdoorKind { stats?.kind ?? .run }
    var walking:Double { max(0,metres-(stats?.buggy ?? 0)) }
    var pace:Double? { metres >= 20 ? seconds*1000/metres : nil }
    mutating func append(_ fix:CLLocation, from last:CLLocation?, elapsed:Double) -> Bool {
        guard fix.horizontalAccuracy >= 0, fix.horizontalAccuracy <= 25 else {return false}
        if let last {
            let dt = fix.timestamp.timeIntervalSince(last.timestamp)
            let d = fix.distance(from:last)
            guard dt > 0 else {return false}
            if dt > 25 { tracks.append([]) }
            else {
                guard fix.speed != 0, d >= 3, d/dt <= 12 else {return false}
                if stats?.riding == true { stats?.buggy += d }
                let threshold = Double(splits.count+1)*1000
                if metres+d >= threshold {
                    let at = elapsed - dt*(1-(threshold-metres)/d)
                    splits.append(max(0,at-splits.reduce(0,+)))
                    stats?.markers.append([fix.coordinate.latitude,fix.coordinate.longitude])
                }
                if metres < 1609.344 && metres+d >= 1609.344 { mile = elapsed-dt*(1-(1609.344-metres)/d) }
                moving = (moving ?? 0)+dt
                if fix.verticalAccuracy > 0 && fix.verticalAccuracy < 10 && last.verticalAccuracy > 0 && last.verticalAccuracy < 10 {
                    gain = (gain ?? 0)+max(0,fix.altitude-last.altitude)
                }
                metres += d
            }
        } else { tracks.append([]) }
        tracks[tracks.count-1].append([fix.coordinate.latitude,fix.coordinate.longitude])
        return true
    }
}

#if os(iOS)
@MainActor final class RunTracker:NSObject,ObservableObject,@preconcurrency CLLocationManagerDelegate {
    private let gps = CLLocationManager()
    private let sensor = Sensors()
    private let audio = OutdoorAudio()
    private var previous:CLLocation?
    private var began:Date?
    private var carried = 0.0
    private var rideStart:Double?
    private var samples = [(time:Double,metres:Double)]()
    private var lastAlert = -100.0
    private var outsideSince:Double?
    private var direction = 0
    private var lastBeat = Date.distantPast
    private var bpm:Int?
    private var file:URL?
    private var owner = ""
    private var checkpoint = -15.0
    private var stopped:Date?
    private let speech = AVSpeechSynthesizer()
    @Published var auto = false
    @Published var miles = false
    var unitDistance:Double {miles ? 1609.344 : 1000}
    func displayDistance(_ m:Double)->String {String(format:miles ? "%.2f mi" : "%.2f km",m/unitDistance)}
    func displayPace(_ t:Double?)->String {t.map{clock($0*unitDistance/1000)+(miles ? " /mi" : " /km")} ?? "–"}
    @Published var waitingMove = false
    @Published var goal = ""
    private var draft:URL? { file?.appendingPathExtension("draft") }
    func persist(){
        guard let draft else {return}
        var item = run
        item.seconds = elapsed(.now)
        do { try JSONEncoder().encode(item).write(to:draft,options:[.atomic,.completeFileProtectionUntilFirstUserAuthentication]) }
        catch { message = "Checkpoint unavailable. Check storage." }
    }
    func publish(){
        guard let device = Device.current, device.account == owner else {return}
        let rows = saved.map { r -> [String:Any] in
            var a:[String:Any] = ["id":r.id.uuidString,"kind":r.kind.rawValue,"at":r.date.timeIntervalSince1970*1000,"m":r.walking,"total":r.metres,"s":r.seconds,"splits":r.splits,"source":"iPhone","ride":r.stats?.ridingTime ?? 0]
            a["hr"] = r.stats?.average
            if let peak = r.stats?.peak,peak > 0 {a["peak"] = peak}
            a["zones"] = r.stats?.zoneTime
            a["pulse"] = r.pulseLog
            a["kcal"] = r.energy
            a["steps"] = r.steps
            a["gain"] = r.gain
            a["moving"] = r.moving
            a["mile"] = r.mile
            a["plan"] = r.plan
            a["name"] = r.title

            a["holes"] = r.holes
            a["wall"] = r.end?.timeIntervalSince(r.date)
            return a
        }
        device.send(["owner56":owner,"rows56":rows])
    }
    func readTotals(_ item:RunRecord) async {
        guard HKHealthStore.isHealthDataAvailable() else {return}
        let store = HKHealthStore()
        let energy = HKQuantityType(.activeEnergyBurned)
        let steps = HKQuantityType(.stepCount)
        do {
            try await store.requestAuthorization(toShare:[],read:[energy,steps])
            let range = HKQuery.predicateForSamples(withStart:item.date,end:item.end ?? item.date.addingTimeInterval(item.seconds),options:.strictStartDate)
            let e = try? await HKStatisticsQueryDescriptor(predicate:.quantitySample(type:energy,predicate:range),options:.cumulativeSum).result(for:store)
            let n = try? await HKStatisticsQueryDescriptor(predicate:.quantitySample(type:steps,predicate:range),options:.cumulativeSum).result(for:store)
            guard let i = saved.firstIndex(where:{$0.id == item.id}) else {return}
            var copy = saved
            if let v = e?.sumQuantity(){copy[i].energy = Int(v.doubleValue(for:.kilocalorie()).rounded())}
            if let v = n?.sumQuantity(){copy[i].steps = Int(v.doubleValue(for:.count()))}
            if write(copy) {summary = copy[i];message = "Health totals updated where available."}
        } catch {message = "Apple Health unavailable."}
    }
    @Published var waiting = false
    @Published var kind:OutdoorKind = .run
    @Published var maxHR = 190
    @Published var voice = false
    @Published var alerts = false
    @Published var target = 360
    @Published var livePace:Double?
    @Published var cue = ""
    @Published var devices = [String:String]()
    @Published var sensorState = ""
    @Published var sensorName = ""
    @Published var run = RunRecord()
    @Published var saved = [RunRecord]()
    @Published var summary:RunRecord?
    @Published var active = false
    @Published var paused = false
    @Published var message = "Start outdoors with a clear view of the sky."
    var fileUnavailable:Bool { file == nil }
    override init(){
        super.init()
        gps.delegate = self
        gps.activityType = .fitness
        gps.desiredAccuracy = kCLLocationAccuracyBest
        gps.distanceFilter = 4
        gps.pausesLocationUpdatesAutomatically = false
        gps.allowsBackgroundLocationUpdates = true
        gps.showsBackgroundLocationIndicator = true
        audio.failure = { [weak self] in self?.cue = "Audio unavailable" }
    }
    func scan() {
        disconnect()
        sensor.outdoorEvent = { [weak self] event in
            guard let self else { return }
            if let status = event["ble"] as? String, self.sensorState != status { self.sensorState = status }
            if let id = event["device"] as? String, let name = event["name"] as? String { self.devices[id] = name }
            if let value = event["hr"] as? Int {
                let now = Date()
                if self.active && !self.paused && !self.waitingMove {
                    let t = self.elapsed(now)
                    if t - (self.run.pulseLog?.last?.first ?? -10) >= 10 {
                        if self.run.pulseLog == nil {self.run.pulseLog = []}
                        self.run.pulseLog?.append([t,Double(value)])
                    }
                    self.run.stats?.record(value, previous:self.bpm, interval:now.timeIntervalSince(self.lastBeat))
                }
                self.bpm = self.paused ? nil : value; self.lastBeat = now
            }
        }
        sensor.findOutdoor()
    }
    func connect(_ id:String) {
        sensorName = devices[id] ?? "Sensor"
        devices = [:]; sensor.chooseOutdoor(id)
    }
    func disconnect(){
        sensor.endOutdoor(); devices = [:]; bpm = nil; sensorName = ""; sensorState = ""
    }
    func pulse(_ date:Date) -> Int? { !paused && date.timeIntervalSince(lastBeat) <= 10 && sensorState == "Connected" ? bpm : nil }
    func pace(_ date:Date) -> Double? {
        guard let previous, date.timeIntervalSince(previous.timestamp) < 12 else {return nil}
        return livePace
    }
    func load(_ owner:String) {
        guard file == nil else {return}
        do {
            var dir = URL.applicationSupportDirectory.appending(path:"Runs")
            try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
            var settings = URLResourceValues()
            settings.isExcludedFromBackup = true
            try dir.setResourceValues(settings)
            let url = dir.appending(path:owner+".json")
            if FileManager.default.fileExists(atPath:url.path) {
                saved = try JSONDecoder().decode([RunRecord].self,from:Data(contentsOf:url))
            }
            file = url
            self.owner = owner
            publish()
            let req = Device.current?.outdoorRequest ?? [:]
            if let id = req["show"] as? String {summary = saved.first{$0.id.uuidString == id}}
            miles = req["miles"] as? Bool == true
            if let k = req["kind"] as? String, let activity = OutdoorKind(rawValue:k){kind = activity}
            goal = req["goal"] as? String ?? ""
            if let draft,let data = try? Data(contentsOf:draft),let item = try? JSONDecoder().decode(RunRecord.self,from:data),!saved.contains(where:{$0.id == item.id}){
                run = item;kind = item.kind;active = true;paused = true;carried = item.seconds;summary = nil
                message = "Recovered activity · resume or finish"
            }
        } catch {message = "Could not open run history. Check device storage."}
    }
    func write(_ records:[RunRecord]) -> Bool {
        guard let file else {return false}
        do {
            try JSONEncoder().encode(records).write(to:file,options:[.atomic,.completeFileProtection])
            saved = records
            publish()
            return true
        } catch {message = "Could not save changes. Unlock your phone and retry.";return false}
    }
    func start(){
        guard !fileUnavailable, !active || paused else {return}
        switch gps.authorizationStatus {
        case .notDetermined: waiting = true;gps.requestWhenInUseAuthorization()
        case .authorizedAlways,.authorizedWhenInUse:
            waiting = false
            guard gps.accuracyAuthorization == .fullAccuracy else {message = "Enable Precise Location in Settings.";return}
            if !active {
                run = RunRecord(stats:OutdoorStats(kind:kind,maxHR:maxHR))
                let req = Device.current?.outdoorRequest ?? [:]
                if req["kind"] as? String == kind.rawValue {
                    run.plan = req["plan"] as? String
                    run.intervals = req["intervals"] as? [Double]
                }
                checkpoint = -15
                carried = 0; lastAlert = -100; bpm = nil
            }
            active = true; paused = false; began = Date();previous = nil
            if run.stats?.riding == true { rideStart = carried }
            gps.distanceFilter = auto ? kCLDistanceFilterNone : 4
            message = "Acquiring GPS…";gps.startUpdatingLocation()
        default: waiting = false;message = "Allow location while using BlackBelt in Settings."
        }
    }
    func elapsed(_ date:Date) -> Double {carried + max(0,began.map{date.timeIntervalSince($0)} ?? 0)}
    func setRiding(_ value:Bool) {
        if let rideStart { run.stats?.ridingTime += max(0,elapsed(.now)-rideStart) }
        rideStart = value ? elapsed(.now) : nil
        run.stats?.riding = value
        previous = nil
    }
    func pause(){
        guard active,!paused else {return}
        run.seconds = elapsed(.now);carried = run.seconds;began = nil
        if let rideStart { run.stats?.ridingTime += max(0,carried-rideStart); self.rideStart = nil }
        persist();waitingMove = false;stopped = nil;speech.stopSpeaking(at:.immediate)
        gps.stopUpdatingLocation();previous = nil;paused = true;message = "Paused"
        samples.removeAll();livePace = nil;outsideSince = nil;cue = "";bpm = nil;audio.stop()
    }
    func discard(){
        pause();disconnect()
        if let draft {try? FileManager.default.removeItem(at:draft)}
        waiting = false;active = false;paused = false
        message = "Ready for your next activity."
    }
    func finish(){
        pause()
        guard run.metres > 0 else {message = "No distance recorded. Resume or discard.";return}
        run.end = Date()
        if write([run]+saved) {Device.current?.outdoorRequest = [:];goal = "";summary = run;discard();message = "Saved on this iPhone."}
    }
    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager){
        if waiting && manager.authorizationStatus != .notDetermined {start()}
        if active && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted || manager.accuracyAuthorization != .fullAccuracy) { pause();message = "Paused. Check location permissions." }
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error){if active && !paused {message = "GPS unavailable"}}
    func locationManager(_ manager:CLLocationManager,didUpdateLocations fixes:[CLLocation]){
        if waitingMove,let fix = fixes.last,fix.speed >= 0.8,fix.horizontalAccuracy >= 0,fix.horizontalAccuracy < 20 {
            waitingMove = false;stopped = nil;began = fix.timestamp;lastBeat = .distantPast
        }
        guard let began,active,!paused else {return}
        for fix in fixes where fix.timestamp >= began && fix.timestamp.timeIntervalSinceNow > -30 {
            if auto && fix.horizontalAccuracy >= 0 && fix.horizontalAccuracy < 20 && fix.speed >= 0 {
                if fix.speed < 0.45 {
                    if stopped == nil {stopped = fix.timestamp}
                    if !waitingMove,let stopped,fix.timestamp.timeIntervalSince(stopped)>8 {
                        waitingMove = true;carried = elapsed(stopped);self.began = nil;previous = nil;message = "Auto-paused"
                    }
                    if waitingMove {return}
                } else {stopped = nil}
            }
            let time = elapsed(fix.timestamp)
            let count = run.splits.count
            let gap = previous.map {fix.timestamp.timeIntervalSince($0.timestamp)} ?? 100
            guard run.append(fix,from:previous,elapsed:time) else {continue}
            previous = fix;message = "GPS ±\(Int(fix.horizontalAccuracy)) m"
            if let targets = run.intervals {
                let i = run.breaks?.count ?? 0
                if i < targets.count && run.metres >= targets[i] {
                    if run.breaks == nil {run.breaks = []}
                    run.breaks?.append(time)
                    let instruction = i+1 == targets.count ? "Target reached" : (i%2 == 0 ? "Recover" : "Next effort")
                    goal = instruction
                    speech.speak(AVSpeechUtterance(string:instruction))
                }
            }
            if time-checkpoint >= 15 {checkpoint = time;persist()}
            if gap > 12 { samples.removeAll();livePace = nil;outsideSince = nil;cue = "" }
            if count < run.splits.count && voice {
                audio.play(.kilometre);lastAlert = time
            }
            guard kind != .golf else {continue}
            samples.append((time,run.metres))
            samples.removeAll {time-$0.time > 30}
            guard let first = samples.first,time-first.time >= 10,run.metres-first.metres >= 10 else {continue}
            let current = 1000*(time-first.time)/(run.metres-first.metres)
            livePace = current
            guard alerts else {continue}
            let delta = current-Double(target)
            let next = abs(delta) <= 20 ? 0 : (delta > 0 ? 1 : -1)
            if next == 0 {outsideSince = nil;cue = "On pace";continue}
            if outsideSince == nil || next != direction {outsideSince = time;direction = next;cue = ""}
            if let outsideSince,time-outsideSince >= 15 {
                cue = next > 0 ? "Behind target pace" : "Ahead of target pace"
                if time-lastAlert >= 60 {audio.play(next > 0 ? .behind : .ahead);lastAlert = time}
            }
        }
    }
}

private struct RouteView:View {
    let run:RunRecord
    var live = false
    @State private var camera:MapCameraPosition = .automatic
    private func point(_ pair:[Double]) -> CLLocationCoordinate2D {
        CLLocationCoordinate2D(latitude:pair[0],longitude:pair[1])
    }
    var body:some View {
        if let last = run.tracks.last?.last {
            Map(position:$camera) {
                ForEach(run.tracks.indices,id:\.self) { i in
                    MapPolyline(coordinates:run.tracks[i].map { point($0) }).stroke(wine,lineWidth:5)
                }
                if let first = run.tracks.first?.first {
                    Annotation("Start",coordinate:point(first)) {
                        Circle().fill(wine).frame(width:14,height:14).overlay(Circle().stroke(.white,lineWidth:2))
                    }.annotationTitles(.hidden)
                }
                if let markers = run.stats?.markers {
                    ForEach(markers.indices,id:\.self) { index in
                        Annotation("Kilometre",coordinate:point(markers[index])) {
                            Text("\(index+1)").font(.caption.bold()).foregroundStyle(.black)
                                .frame(width:25,height:25).background(.white,in:Circle()).overlay(Circle().stroke(wine))
                        }.annotationTitles(.hidden)
                    }
                }
                Annotation(live ? "Latest" : "Finish",coordinate:point(last)) {
                    Circle().fill(.blue).frame(width:18,height:18).overlay(Circle().stroke(.white,lineWidth:3))
                        .padding(7).background(.blue.opacity(0.2),in:Circle())
                }.annotationTitles(.hidden)
            }
            .overlay(alignment:.bottomTrailing) {
                Button {camera = .automatic} label:{
                    Image(systemName:"location.fill").frame(width:44,height:44).background(.regularMaterial,in:Circle())
                }.accessibilityLabel("Fit full route").padding(8)
            }
            .frame(height:live ? 192 : 245).clipShape(RoundedRectangle(cornerRadius:8))
        } else {
            Label("Waiting for a GPS fix",systemImage:"location").frame(maxWidth:.infinity,minHeight:115)
                .background(.quaternary,in:RoundedRectangle(cornerRadius:8))
        }
    }
}
private let zoneColours:[Color] = [.blue,.teal,.orange,.red,.purple]
private struct PulsePanel:View {
    let bpm:Int
    let zone:Int
    let name:String
    var body:some View {
        VStack {
            HStack {
                Image(systemName:"heart.fill").foregroundStyle(.red)
                Text("\(bpm)").font(.largeTitle.bold()).monospacedDigit()
                Text("bpm")
                Spacer()
                VStack(alignment:.trailing){
                    Text("Zone \(zone+1)").font(.headline)
                    Text(name+" · Live").font(.caption).lineLimit(1)
                }
            }
            HStack(spacing:3){
                ForEach(0..<5,id:\.self) { i in
                    Capsule().fill(zoneColours[i]).frame(height:9).overlay {
                        if i == zone {Circle().fill(.white).frame(width:14,height:14).overlay(Circle().stroke(.black,lineWidth:2))}
                    }
                }
            }
        }
    }
}
private struct Splits:View {
    let run:RunRecord
    var body:some View {
        if let last = run.splits.last {
            DisclosureGroup {
                ForEach(run.splits.indices,id:\.self) { i in
                    LabeledContent("Kilometre \(i+1)",value:paceText(run.splits[i]))
                }
            } label: {
                LabeledContent("Last split · km \(run.splits.count)",value:paceText(last)).font(.headline)
            }.padding(.vertical,6)
        }
    }
}

private struct ActivityReport:View {
    let run:RunRecord
    var body:some View {
        VStack(alignment:.leading,spacing:14) {
            Label(run.kind.rawValue,systemImage:run.kind.icon).font(.title.bold())
            Text(run.date.formatted()).foregroundStyle(.secondary)
            if let energy = run.energy {LabeledContent("Active energy",value:"\(energy) kcal")}
            if let steps = run.steps {LabeledContent("Steps",value:String(steps))}
            if let points = run.pulseLog,points.count > 1 {
                Chart(points.indices,id:\.self){ i in
                    LineMark(x:.value("Minutes",points[i][0]/60),y:.value("BPM",points[i][1]))
                }.foregroundStyle(wine).frame(height:130)
            }
            LabeledContent("Active time",value:clock(run.seconds))
            LabeledContent("Route distance",value:distance(run.metres))
            if run.kind == .golf, let stats = run.stats {
                LabeledContent("On foot",value:distance(run.walking)+" · "+clock(max(0,run.seconds-stats.ridingTime)))
                LabeledContent("In buggy",value:distance(stats.buggy)+" · "+clock(stats.ridingTime))
            } else {
                LabeledContent("Average pace",value:paceText(run.pace))
                if let best = run.splits.min() { LabeledContent("Fastest kilometre",value:paceText(best)) }
            }
            if let stats = run.stats,let average = stats.average {
                Divider()
                LabeledContent("Average heart rate",value:"\(average) bpm")
                LabeledContent("Peak heart rate",value:"\(stats.peak) bpm")
                Text("Time in zones · max \(stats.maxHR) bpm").font(.headline)
                ForEach(0..<5,id:\.self) { i in
                    HStack {
                        Text("Z\(i+1)")
                        ProgressView(value:min(stats.zoneTime[i],run.seconds),total:max(1,run.seconds)).tint(zoneColours[i])
                        Text(clock(stats.zoneTime[i])).monospacedDigit()
                    }
                }
                Text("Only time with a live sensor reading is counted.").font(.caption)
            }
            RouteView(run:run)
            if run.kind != .golf { Splits(run:run) }
        }
    }
}

struct RunScreen: View {
    let owner:String
    let close:()->Void
    @StateObject private var tracker = RunTracker()
    @State private var confirmDiscard = false
    @State private var confirmFinish = false
    @State private var remove:UUID?
    @State private var locked = false
    @State private var pairing = false
    @State private var importing = false
    @State private var csv:URL?

    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:14) {
                    if !tracker.goal.isEmpty {Text(tracker.goal).font(.headline)}
                    if tracker.active { live }
                    else if let result = tracker.summary {
                        Label("Saved on this iPhone",systemImage:"checkmark.circle.fill").foregroundStyle(.secondary)
                        ActivityReport(run:result)
                        ActivityEditor(tracker:tracker,item:result).id(result.id)
                        Button("Back to activities"){tracker.summary = nil}.buttonStyle(.borderedProminent)
                    } else { setup }
                }.padding(.horizontal,16).padding(.vertical,10)
            }
            .scrollDisabled(locked)
            .allowsHitTesting(!locked)
            .accessibilityHidden(locked)
            .safeAreaInset(edge:.bottom) { if tracker.active { controls } }
            .navigationTitle(tracker.active ? "" : (tracker.summary == nil ? "Outdoor activities" : "Summary"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar(tracker.active ? .hidden : .visible,for:.navigationBar)
            .toolbar { if !tracker.active {Button("Done",action:close)} }
        }
        .tint(wine)
        .onAppear {tracker.load(owner)}
        .fileImporter(isPresented:$importing,allowedContentTypes:[.json]) { result in
            do {
                let url = try result.get()
                let access = url.startAccessingSecurityScopedResource()
                defer {if access {url.stopAccessingSecurityScopedResource()}}
                let r = try JSONDecoder().decode(RunRecord.self,from:Data(contentsOf:url))
                guard r.validBackup, !tracker.saved.contains(where:{$0.id == r.id}) else {tracker.message = "Invalid or duplicate backup.";return}
                if tracker.write([r]+tracker.saved){tracker.summary = r}
            } catch {tracker.message = "Backup could not be opened."}
        }
        .onDisappear {if tracker.active {tracker.pause()};tracker.disconnect()}
        .alert("Finish and save?",isPresented:$confirmFinish) {
            Button("Finish & save"){tracker.finish()}
            Button("Cancel",role:.cancel){}
        }
        .alert("Discard this activity?",isPresented:$confirmDiscard){
            Button("Discard",role:.destructive){tracker.discard()}
            Button("Cancel",role:.cancel){}
        }
        .alert("Delete this saved activity and route?",isPresented:Binding(get:{remove != nil},set:{if !$0 {remove = nil}}),presenting:remove) { id in
            Button("Delete",role:.destructive){_ = tracker.write(tracker.saved.filter{$0.id != id})}
            Button("Cancel",role:.cancel){}
        }
    }

    @ViewBuilder private var setup:some View {
        Picker("Activity",selection:$tracker.kind) {
            ForEach(OutdoorKind.allCases,id:\.self) { k in Text(k.rawValue).tag(k) }
        }.pickerStyle(.segmented).disabled(tracker.waiting)
        .onChange(of:tracker.kind) { _,kind in tracker.target = kind == .walk ? 600 : 360 }
        Label(tracker.kind == .golf ? "Golf · fitness & route" : "Outdoor "+tracker.kind.rawValue.lowercased(),systemImage:tracker.kind.icon)
            .font(.title2.bold())
        Text(tracker.message).foregroundStyle(.secondary)
        if tracker.kind == .golf {
            Text("Starts on foot. Switch to Buggy when riding to keep your walking distance separate. Both modes record GPS.")
        }
        Button {tracker.start()} label:{
            Label(tracker.waiting ? "Waiting for permission" : "Start "+tracker.kind.rawValue.lowercased(),systemImage:"play.fill")
                .font(.headline).frame(maxWidth:.infinity,minHeight:44)
        }.buttonStyle(.borderedProminent).disabled(tracker.fileUnavailable || tracker.waiting)
        Toggle("Show miles during recording",isOn:$tracker.miles)
        Toggle("Auto-pause when stationary",isOn:$tracker.auto)
        Toggle("Announce each kilometre",isOn:$tracker.voice)
        if tracker.kind != .golf {
            Toggle("Spoken pace alerts",isOn:$tracker.alerts)
            if tracker.alerts {
                Stepper("Target "+paceText(Double(tracker.target)),value:$tracker.target,in:120...1800,step:5)
                Text("Alerts after 15 seconds outside ±20 sec/km, at most once a minute.").font(.caption)
            }
        }
        Stepper("Max heart rate · \(tracker.maxHR) bpm",value:$tracker.maxHR,in:100...240)
        Text("Adjust this example maximum for your own zones. Zones 2–5 start at 60%, 70%, 80% and 90%.").font(.caption).foregroundStyle(.secondary)
        sensorPicker
        Text("GPS continues with the screen off. Routes stay here. Activity summaries sync to your account.").font(.footnote).foregroundStyle(.secondary)
        Button("Restore a private activity backup"){importing = true}
        if !tracker.saved.isEmpty {
            Button("Prepare activity CSV"){
                var lines = ["GMT,activity,metres_on_foot,active_seconds,kcal,bpm"]
                for r in tracker.saved {
                    let kcal = r.energy.map{String($0)} ?? ""
                    let bpm = r.stats?.average.map{String($0)} ?? ""
                    lines.append([r.date.ISO8601Format(),r.kind.rawValue,String(r.walking),String(r.seconds),kcal,bpm].joined(separator:","))
                }
                let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".csv")
                do {try Data(lines.joined(separator:"\n").utf8).write(to:url,options:.completeFileProtection);csv = url}
                catch {tracker.message = "CSV export unavailable."}
            }
            if let csv {ShareLink(item:csv){Text("Share CSV")}}
            Divider()
            Text("Activity history").font(.title2.bold())
            ForEach(tracker.saved) { item in
                DisclosureGroup {
                    ActivityReport(run:item)
                    Button("Edit, import Health totals or export"){tracker.summary = item}
                    Button("Delete activity",role:.destructive){remove = item.id}.padding(.vertical)
                } label:{
                    VStack(alignment:.leading){
                        Text((item.title?.isEmpty == false ? item.title! : item.kind.rawValue)+" · "+distance(item.metres)).font(.headline)
                        Text(item.date.formatted()).font(.caption)
                        Text(item.line).font(.caption)
                        RoutePreview(item:item).frame(height:54)
                    }
                }
                Divider()
            }
        }
    }
    @ViewBuilder private var sensorPicker:some View {
        DisclosureGroup("WHOOP · Bluetooth heart rate",isExpanded:$pairing) {
            VStack(alignment:.leading,spacing:10) {
                Text("Enable HR Broadcast in WHOOP, then scan and choose your device.").font(.footnote)
                HStack {
                    Button("Scan"){tracker.scan()}.buttonStyle(.bordered)
                    if !tracker.sensorState.isEmpty {Button("Disconnect"){tracker.disconnect()}.buttonStyle(.bordered)}
                }
                ForEach(tracker.devices.keys.sorted(),id:\.self){ id in
                    Button((tracker.devices[id] ?? "Sensor")+" · "+String(id.suffix(4))){tracker.connect(id)}
                }
            }.frame(maxWidth:.infinity,alignment:.leading)
        }
        if !tracker.sensorState.isEmpty && (pairing || !tracker.active) {
            Text(tracker.sensorState).font(.caption)
        }
    }
    @ViewBuilder private var live:some View {
        HStack {
            Image("BeltMark").resizable().frame(width:36,height:36).clipShape(RoundedRectangle(cornerRadius:8))
            VStack(alignment:.leading,spacing:0){
                Text("BlackBelt").font(.title3.bold()).fontWidth(.condensed)
                Text("BOOTCAMP").font(.caption2.bold()).tracking(2)
            }
            Spacer()
            Text(tracker.message).font(.caption.weight(.medium)).multilineTextAlignment(.trailing)
        }
        TimelineView(.periodic(from:.now,by:1)) { context in
            hero(context.date)
            if let pulse = tracker.pulse(context.date),let stats = tracker.run.stats {
                PulsePanel(bpm:pulse,zone:stats.zone(pulse),name:tracker.sensorName)
            } else if !tracker.sensorState.isEmpty && !tracker.paused {
                Text(tracker.sensorState == "Connected" ? "Waiting for heart rate…" : tracker.sensorState).font(.footnote)
            }
        }
        if tracker.kind == .golf {
            Picker("Travel mode",selection:Binding(get:{tracker.run.stats?.riding ?? false},set:{ tracker.setRiding($0) })) {
                Text("On foot").tag(false)
                Text("Buggy").tag(true)
            }.pickerStyle(.segmented).disabled(tracker.paused)
        }
        RouteView(run:tracker.run,live:true)
        if tracker.kind != .golf { Splits(run:tracker.run) }
        sensorPicker
        if tracker.paused { Button("Discard activity",role:.destructive){confirmDiscard = true}.padding(.vertical) }
    }
    private func hero(_ date:Date) -> some View {
        let elapsed = tracker.elapsed(date)
        let golf = tracker.kind == .golf
        let avg = tracker.run.metres >= 20 ? elapsed*1000/tracker.run.metres : nil
        return VStack(spacing:7){
            HStack {
                Circle().fill(tracker.paused ? Color.orange : Color.red).frame(width:10,height:10)
                Text(tracker.paused ? "PAUSED" : "OUTDOOR "+tracker.kind.rawValue.uppercased()).font(.subheadline.bold())
                Spacer()
                Image(systemName:tracker.kind.icon)
            }
            Text(clock(elapsed)).font(.system(size:76,weight:.black)).fontWidth(.condensed).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.55)
            Divider().overlay(.white.opacity(0.35))
            HStack {
                metric(golf ? "Total route" : "Distance",tracker.displayDistance(tracker.run.metres))
                metric(golf ? "On foot" : "Current pace",golf ? tracker.displayDistance(tracker.run.walking) : tracker.displayPace(tracker.pace(date)))
            }
            Text(golf ? "Buggy · "+tracker.displayDistance(tracker.run.stats?.buggy ?? 0) : "Avg pace "+tracker.displayPace(avg)).font(.subheadline.bold())
            if tracker.alerts && !golf {
                let status = tracker.pace(date) == nil ? "–" : tracker.cue
                Text("Target "+tracker.displayPace(Double(tracker.target))+" · "+status).font(.caption)
            }
        }.padding(16).foregroundStyle(.primary)
        .overlay(alignment:.top){Rectangle().fill(wine).frame(height:4)}
        .overlay(alignment:.bottom){Divider()}
    }
    private func metric(_ label:String,_ value:String) -> some View {
        VStack(alignment:.leading,spacing:3){
            Text(label).font(.subheadline)
            Text(value).font(.title.bold()).fontWidth(.condensed).monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
        }.frame(maxWidth:.infinity,alignment:.leading)
    }
    private var controls:some View {
        HStack(spacing:8) {
            if locked {
                Label("Hold to unlock",systemImage:"lock.fill").frame(maxWidth:.infinity,minHeight:56)
                    .contentShape(Rectangle()).onLongPressGesture(minimumDuration:1.2){locked = false}
                    .accessibilityAddTraits(.isButton).accessibilityAction { locked = false }
            } else {
                Button {if tracker.paused {tracker.start()} else {tracker.pause()}} label:{
                    Label(tracker.paused ? "Resume" : "Pause",systemImage:tracker.paused ? "play.fill" : "pause.fill")
                        .frame(maxWidth:.infinity,minHeight:56).background(wine,in:RoundedRectangle(cornerRadius:6)).foregroundStyle(.white)
                }
                Button {confirmFinish = true} label:{
                    Text("Finish & save").frame(maxWidth:.infinity,minHeight:56)
                        .overlay(RoundedRectangle(cornerRadius:6).stroke(wine,lineWidth:2))
                }
                Button {locked = true} label:{Image(systemName:"lock.open").frame(width:44,height:56)}.accessibilityLabel("Lock controls")
            }
        }.font(.headline).lineLimit(1).minimumScaleFactor(0.68).padding(12).background(Color(uiColor:.systemBackground))
    }
}
#endif
#if os(iOS)
private struct RoutePreview:View {
    let item:RunRecord
    var body:some View {
        Canvas { context,size in
            let points = item.tracks.flatMap{$0}
            let xs = points.map{$0[1]}, ys = points.map{$0[0]}
            guard let x = xs.min(),let y = ys.min(),let right = xs.max(),let top = ys.max() else {return}
            let scale = min((size.width-6)/max(0.000001,right-x),(size.height-6)/max(0.000001,top-y))
            var path = Path()
            for segment in item.tracks {
                for (index,p) in segment.enumerated(){
                    let point = CGPoint(x:3+(p[1]-x)*scale,y:3+(top-p[0])*scale)
                    if index == 0 {path.move(to:point)} else {path.addLine(to:point)}
                }
            }
            context.stroke(path,with:.color(wine),lineWidth:2)
        }
    }
}
private struct ActivityEditor:View {
    @ObservedObject var tracker:RunTracker
    let item:RunRecord
    @State private var name = ""
    @State private var notes = ""
    @State private var holes = 0
    @State private var radius = 300
    @State private var file:URL?
    @State private var status = ""
    func export(_ backup:Bool){
        do {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+(backup ? ".json" : ".gpx"))
            if backup {try JSONEncoder().encode(item).write(to:url,options:.completeFileProtection)}
            else {
                let all = item.tracks.flatMap{$0}
                guard let a = all.first,let b = all.last else {return}
                func location(_ p:[Double])->CLLocation {CLLocation(latitude:p[0],longitude:p[1])}
                var xml = "<gpx version=\"1.1\" creator=\"BlackBelt\" xmlns=\"http://www.topografix.com/GPX/1/1\"><trk>"
                for segment in item.tracks {
                    var open = false
                    for p in segment {
                        let point = location(p)
                        if min(point.distance(from:location(a)),point.distance(from:location(b))) < Double(radius) {
                            if open {xml += "</trkseg>";open = false}
                            continue
                        }
                        if !open {xml += "<trkseg>";open = true}
                        xml += "<trkpt lat=\"\(p[0])\" lon=\"\(p[1])\"/>"
                    }
                    if open {xml += "</trkseg>"}
                }
                guard xml.contains("<trkpt") else {status = "No points outside privacy zones.";return}
                try Data((xml+"</trk></gpx>").utf8).write(to:url,options:.completeFileProtection)
            }
            file = url;status = ""
        } catch {status = "Could not prepare export."}
    }
    var body:some View {
        VStack(alignment:.leading,spacing:12){
            TextField(item.kind == .golf ? "Course name" : "Activity name",text:$name).textFieldStyle(.roundedBorder)
            TextField("Private notes",text:$notes,axis:.vertical).textFieldStyle(.roundedBorder)
            if item.kind == .golf {Stepper("Holes · \(holes)",value:$holes,in:0...36)}
            Button("Save details"){
                var updated = item
                updated.title = name;updated.notes = notes;updated.holes = holes
                if tracker.write(tracker.saved.map{$0.id == item.id ? updated : $0}) {tracker.summary = updated;status = "Saved"}
            }.buttonStyle(.borderedProminent)
            Button("Import active calories and steps from Health"){Task {await tracker.readTotals(item)}}
            Text("Uses samples during this activity, including pauses. Missing readings remain blank.").font(.caption)
            DisclosureGroup("Route export and private backup"){
                Stepper("Hide start and finish · \(radius) m",value:$radius,in:0...2000,step:100).onChange(of:radius){_,_ in file = nil}
                Button("Prepare GPX"){file = nil;export(false)}
                Text("Private backup includes the entire route, notes and heart rate. Only save to a private location.").font(.caption)
                Button("Prepare full backup"){file = nil;export(true)}
                if let file {ShareLink(item:file){Text("Share "+file.pathExtension.uppercased())}}
            }
            Text(status).font(.caption)
        }.onAppear{name = item.title ?? "";notes = item.notes ?? "";holes = item.holes ?? 0}
    }
}
#endif
