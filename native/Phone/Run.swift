import SwiftUI
import CoreLocation
import MapKit

private func clock(_ seconds:Double) -> String {
    let n = max(0,Int(seconds.rounded()))
    return String(format:"%d:%02d",n/60,n%60)
}

struct RunRecord: Codable,Identifiable {
    var id = UUID()
    var date = Date()
    var seconds = 0.0
    var metres = 0.0
    var splits = [Double]()
    var tracks = [[[Double]]]()
    var pace:String { metres >= 20 ? clock(seconds*1000/metres) : "–" }
    mutating func append(_ fix:CLLocation, from last:CLLocation?, elapsed:Double) -> Bool {
        guard fix.horizontalAccuracy >= 0,fix.horizontalAccuracy <= 25 else {return false}
        if let last {
            let dt = fix.timestamp.timeIntervalSince(last.timestamp)
            let d = fix.distance(from:last)
            guard dt > 0 else {return false}
            if dt > 25 { tracks.append([]) }
            else {
                guard d >= 3,d/dt <= 12 else {return false}
                let threshold = Double(splits.count+1)*1000
                if metres+d >= threshold {
                    let at = elapsed - dt*(1-(threshold-metres)/d)
                    splits.append(max(0,at-splits.reduce(0,+)))
                }
                metres += d
            }
        } else { tracks.append([]) }
        tracks[tracks.count-1].append([fix.coordinate.latitude,fix.coordinate.longitude])
        return true
    }
}
@MainActor final class RunTracker:NSObject,ObservableObject,CLLocationManagerDelegate {
    private let gps = CLLocationManager()
    private var previous:CLLocation?
    private var began:Date?
    private var carried = 0.0
    private var waiting = false
    private var file:URL?
    var fileUnavailable:Bool {file == nil}
    @Published var run = RunRecord()
    @Published var saved = [RunRecord]()
    @Published var active = false
    @Published var paused = false
    @Published var message = "Start outdoors with a clear view of the sky."
    override init(){
        super.init()
        gps.delegate = self
        gps.activityType = .fitness
        gps.desiredAccuracy = kCLLocationAccuracyBest
        gps.distanceFilter = 4
        gps.pausesLocationUpdatesAutomatically = false
        gps.allowsBackgroundLocationUpdates = true
        gps.showsBackgroundLocationIndicator = true
    }
    func load(_ owner:String) {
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
        switch gps.authorizationStatus {
        case .notDetermined: waiting = true;gps.requestWhenInUseAuthorization()
        case .authorizedAlways,.authorizedWhenInUse:
            waiting = false
            guard gps.accuracyAuthorization == .fullAccuracy else {message = "Enable Precise Location in Settings.";return}
            if !active { run = RunRecord(); carried = 0 }
            active = true; paused = false; began = Date();previous = nil
            message = "Acquiring GPS…";gps.startUpdatingLocation()
        default: waiting = false;message = "Allow location while using BlackBelt in Settings."
        }
    }
    func elapsed(_ date:Date) -> Double {carried + max(0,began.map{date.timeIntervalSince($0)} ?? 0)}
    func pause(){
        run.seconds = elapsed(.now);carried = run.seconds;began = nil
        gps.stopUpdatingLocation();previous = nil;paused = true;message = "Paused"
    }
    func discard(){
        gps.stopUpdatingLocation();waiting = false;began = nil;active = false;paused = false
        message = "Ready for your next run."
    }
    func finish(){
        pause()
        guard run.metres > 0 else {message = "No distance recorded. Resume or discard.";return}
        if write([run]+saved) {discard();message = "Saved on this iPhone."}
    }
    func locationManagerDidChangeAuthorization(_ manager:CLLocationManager){
        if waiting && manager.authorizationStatus != .notDetermined {start()}
        if active && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted || manager.accuracyAuthorization != .fullAccuracy) { pause();message = "Paused. Check location permissions." }
    }
    func locationManager(_ manager:CLLocationManager,didFailWithError error:Error){message = "GPS unavailable. Check location settings."}
    func locationManager(_ manager:CLLocationManager,didUpdateLocations fixes:[CLLocation]){
        guard let began,active,!paused else {return}
        for fix in fixes where fix.timestamp >= began && fix.timestamp.timeIntervalSinceNow > -30 {
            if run.append(fix,from:previous,elapsed:elapsed(fix.timestamp)){
                previous = fix;message = "GPS · ±\(Int(fix.horizontalAccuracy)) m"
            }
        }
    }
}
private struct RouteView:View {
    let run:RunRecord
    var body:some View {
        if !run.tracks.isEmpty {
            Map {
                ForEach(run.tracks.indices,id:\.self) { i in
                    MapPolyline(coordinates:run.tracks[i].map { CLLocationCoordinate2D(latitude:$0[0],longitude:$0[1]) })
                        .stroke(.pink,lineWidth:5)
                }
                if let point = run.tracks.last?.last {
                    Marker("Latest",coordinate:CLLocationCoordinate2D(latitude:point[0],longitude:point[1])).tint(.pink)
                }
            }.frame(height:255).clipShape(RoundedRectangle(cornerRadius:18))
        }
        ForEach(run.splits.indices,id:\.self) { i in
            LabeledContent("Kilometre \(i+1)",value:clock(run.splits[i])+" /km")
        }
    }
}
struct RunScreen: View {
    let owner:String
    let close:()->Void
    @StateObject private var tracker = RunTracker()
    @State private var confirmDiscard = false
    @State private var remove:UUID?
    var body:some View {
        NavigationStack {
            ScrollView {
                VStack(alignment:.leading,spacing:18) {
                    Text(tracker.message).foregroundStyle(.secondary)
                    if tracker.active {
                        TimelineView(.periodic(from:.now,by:1)) { ctx in
                            let seconds = tracker.elapsed(ctx.date)
                            let km = tracker.run.metres/1000
                            Text(clock(seconds)).font(.system(size:58,weight:.bold)).monospacedDigit()
                            LabeledContent("Distance",value:String(format:"%.2f km",km))
                            LabeledContent("Average pace",value:km > 0.02 ? clock(seconds/km)+" /km" : "–")
                        }
                        HStack {
                            Button(tracker.paused ? "Resume":"Pause"){if tracker.paused {tracker.start()} else {tracker.pause()}}
                            Button("Finish & save"){tracker.finish()}
                            if tracker.paused {Button("Discard",role:.destructive){confirmDiscard = true}}
                        }.buttonStyle(.bordered)
                        RouteView(run:tracker.run)
                    } else {
                        Button("Start run"){tracker.start()}.buttonStyle(.borderedProminent).disabled(tracker.fileUnavailable)
                        ForEach(tracker.saved){ item in
                            DisclosureGroup {
                                Text(clock(item.seconds)+" · "+item.pace+" /km")
                                RouteView(run:item)
                                Button("Delete route and run",role:.destructive){remove = item.id}
                            } label: {
                                Text(item.date,style:.date)
                                Text(String(format:" · %.2f km",item.metres/1000))
                            }
                        }
                    }
                }.padding()
            }.navigationTitle("Outdoor run").toolbar {
                if !tracker.active {Button("Done",action:close)}
            }
        }.tint(.pink).onAppear{tracker.load(owner)}.onDisappear{tracker.discard()}
        .confirmationDialog("Discard this run?",isPresented:$confirmDiscard){Button("Discard",role:.destructive){tracker.discard()}}
        .alert("Delete this saved run?",isPresented:Binding(get:{remove != nil},set:{if !$0 {remove = nil}})){
            Button("Delete",role:.destructive){_ = tracker.write(tracker.saved.filter{$0.id != remove})}
            Button("Cancel",role:.cancel){}
        }
    }
}
