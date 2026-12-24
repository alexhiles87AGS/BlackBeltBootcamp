import SwiftUI
import CoreLocation
import MapKit

private let wine = Color(red:0.63,green:0.055,blue:0.21)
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
                metres += d
            }
        } else { tracks.append([]) }
        tracks[tracks.count-1].append([fix.coordinate.latitude,fix.coordinate.longitude])
        return true
    }
}

#if os(iOS)
@MainActor final class RunTracker:NSObject,ObservableObject,CLLocationManagerDelegate {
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
                if self.active && !self.paused {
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
        } catch {message = "Could not open run history. Check device storage."}
    }
    func write(_ records:[RunRecord]) -> Bool {
        guard let file else {return false}
        do {
            try JSONEncoder().encode(records).write(to:file,options:[.atomic,.completeFileProtection])
            saved = records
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
                carried = 0; lastAlert = -100; bpm = nil
            }
            active = true; paused = false; began = Date();previous = nil
            if run.stats?.riding == true { rideStart = carried }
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
        gps.stopUpdatingLocation();previous = nil;paused = true;message = "Paused"
        samples.removeAll();livePace = nil;outsideSince = nil;cue = "";bpm = nil;audio.stop()
    }
    func discard(){
        pause();disconnect();waiting = false;active = false;paused = false
        message = "Ready for your next activity."
    }
    func finish(){
        pause()
        guard run.metres > 0 else {message = "No distance recorded. Resume or discard.";return}
        if write([run]+saved) {summary = run;discard();message = "Saved on this iPhone."}
    }
    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager){
        if waiting && manager.authorizationStatus != .notDetermined {start()}
        if active && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted || manager.accuracyAuthorization != .fullAccuracy) { pause();message = "Paused. Check location permissions." }
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error){if active && !paused {message = "GPS unavailable"}}
    func locationManager(_ manager:CLLocationManager,didUpdateLocations fixes:[CLLocation]){
        guard let began,active,!paused else {return}
        for fix in fixes where fix.timestamp >= began && fix.timestamp.timeIntervalSinceNow > -30 {
            let time = elapsed(fix.timestamp)
            let count = run.splits.count
            let gap = previous.map {fix.timestamp.timeIntervalSince($0.timestamp)} ?? 100
            guard run.append(fix,from:previous,elapsed:time) else {continue}
            previous = fix;message = "GPS ±\(Int(fix.horizontalAccuracy)) m"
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
            .frame(height:live ? 192 : 245).clipShape(RoundedRectangle(cornerRadius:18))
        } else {
            Label("Waiting for a GPS fix",systemImage:"location").frame(maxWidth:.infinity,minHeight:115)
                .background(.quaternary,in:RoundedRectangle(cornerRadius:18))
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

    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:14) {
                    if tracker.active { live }
                    else if let result = tracker.summary {
                        Label("Saved on this iPhone",systemImage:"checkmark.circle.fill").foregroundStyle(.secondary)
                        ActivityReport(run:result)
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
        .onDisappear {tracker.discard()}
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
        Text("GPS continues with the screen off. Routes and summaries stay on this iPhone under your account.").font(.footnote).foregroundStyle(.secondary)
        if !tracker.saved.isEmpty {
            Divider()
            Text("Activity history").font(.title2.bold())
            ForEach(tracker.saved) { item in
                DisclosureGroup {
                    ActivityReport(run:item)
                    Button("Delete activity",role:.destructive){remove = item.id}.padding(.vertical)
                } label:{
                    VStack(alignment:.leading){
                        Text(item.kind.rawValue+" · "+distance(item.metres)).font(.headline)
                        Text(item.date.formatted()).font(.caption)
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
            Image(systemName:"figure.martial.arts").foregroundStyle(.white).padding(8).background(wine,in:RoundedRectangle(cornerRadius:9))
            VStack(alignment:.leading,spacing:0){
                Text("BlackBelt").font(.headline.bold())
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
            Text(clock(elapsed)).font(.system(size:72,weight:.bold,design:.rounded)).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.55)
            Divider().overlay(.white.opacity(0.35))
            HStack {
                metric(golf ? "Total route" : "Distance",distance(tracker.run.metres))
                metric(golf ? "On foot" : "Current pace",golf ? distance(tracker.run.walking) : paceText(tracker.pace(date)))
            }
            Text(golf ? "Buggy · "+distance(tracker.run.stats?.buggy ?? 0) : "Avg pace "+paceText(avg)).font(.subheadline.bold())
            if tracker.alerts && !golf {
                let status = tracker.pace(date) == nil ? "–" : tracker.cue
                Text("Target "+paceText(Double(tracker.target))+" · "+status).font(.caption)
            }
        }.padding(16).foregroundStyle(.white)
        .background(LinearGradient(colors:[Color(red:0.03,green:0.06,blue:0.15),Color(red:0.20,green:0.035,blue:0.13),wine],startPoint:.topLeading,endPoint:.bottomTrailing),in:RoundedRectangle(cornerRadius:22))
    }
    private func metric(_ label:String,_ value:String) -> some View {
        VStack(alignment:.leading,spacing:3){
            Text(label).font(.subheadline)
            Text(value).font(.title.bold()).monospacedDigit().lineLimit(1).minimumScaleFactor(0.55)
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
                        .frame(maxWidth:.infinity,minHeight:56).background(wine,in:RoundedRectangle(cornerRadius:14)).foregroundStyle(.white)
                }
                Button {confirmFinish = true} label:{
                    Text("Finish & save").frame(maxWidth:.infinity,minHeight:56)
                        .overlay(RoundedRectangle(cornerRadius:14).stroke(wine,lineWidth:2))
                }
                Button {locked = true} label:{Image(systemName:"lock.open").frame(width:44,height:56)}.accessibilityLabel("Lock controls")
            }
        }.font(.headline).lineLimit(1).minimumScaleFactor(0.68).padding(12).background(.regularMaterial)
    }
}
#endif
