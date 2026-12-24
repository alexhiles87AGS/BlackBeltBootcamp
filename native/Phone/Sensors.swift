import CoreBluetooth
import HealthKit
import WatchConnectivity
import WebKit

// Only the currently displayed, first-party workout can receive live data.
@MainActor final class Sensors: NSObject, @preconcurrency CBCentralManagerDelegate, @preconcurrency CBPeripheralDelegate {
    // An outdoor session owns a separate central and never forwards readings to WebKit.
    var outdoorEvent: (([String:Any]) -> Void)?
    func findOutdoor() { scan() }
    func chooseOutdoor(_ uid:String) {
        guard let sensor = found[uid], central?.state == .poweredOn else { return }
        closeBLE()
        selected = sensor
        sensor.delegate = self
        central?.connect(sensor)
        notice("Connecting…")
        armTimeout("Connection timed out. Scan again.")
    }
    func endOutdoor() { closeBLE(); outdoorEvent = nil }
    private weak var page: WKWebView?
    private var central: CBCentralManager?
    private var found = [String:CBPeripheral]()
    private var selected: CBPeripheral?
    private var key = ""
    private var watch = false
    private var rest = 0.0
    private var looking = false
    private var expiry = 0.0
    private var timeout: Task<Void,Never>?
    private let service = CBUUID(string: "180D")
    private let measurement = CBUUID(string: "2A37")
    private func send(_ detail: [String:Any]) {
        if let outdoorEvent { outdoorEvent(detail); return }
        guard let page, page.url?.scheme == "https", page.url?.host == "blackbeltbootcamp.netlify.app" else { return }
        page.callAsyncJavaScript("window.dispatchEvent(new CustomEvent('sensor52',{detail:data}))",
                                  arguments: ["data":detail], in:nil, in:.page, completionHandler:nil)
    }
    func publish() {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return }
        let wc = WCSession.default
        if watch && (!wc.isPaired || !wc.isWatchAppInstalled) {
            send(["key":key,"watch":"Pair your Watch and install BlackBelt on it."])
        }
        try? wc.updateApplicationContext(["rest":rest, "key":watch ? key : "", "expires":expiry])
    }
    func fromWatch(_ id:String, _ time:Double, _ hr:Double?, _ kcal:Double?, _ status:String?) {
        guard watch, key == id, !key.isEmpty else { return }
        var d:[String:Any] = ["key":key, "at":time, "source":"watch"]
        if let hr { d["hr"] = hr }
        if let kcal { d["kcal"] = kcal }
        if let status { d["watch"] = status }
        send(d)
    }
    private func closeBLE() {
        looking = false
        timeout?.cancel()
        if central?.state == .poweredOn {
            central?.stopScan()
            if let selected { central?.cancelPeripheralConnection(selected) }
        }
        selected = nil
        found.removeAll()
    }
    func handle(_ p:[String:Any], _ view:WKWebView) {
        page = view
        if let end = p["rest"] as? Double { rest = end; publish() }
        if p["logout"] != nil { closeBLE(); key = ""; watch = false; rest = 0; publish(); return }
        guard let action = p["sensor"] as? String, let id = p["key"] as? String,
              UUID(uuidString:id) != nil else { return }
        if action == "read" { readHealth(id); return }
        if action == "start" {
            closeBLE()
            key = id
            watch = p["watch"] as? Bool == true
            expiry = Date().timeIntervalSince1970 + 21600
            publish()
            if p["whoop"] as? Bool == true { scan() }
        }
        guard key == id else { return }
        switch action {
        case "scan": scan()
        case "select":
            if let uid = p["device"] as? String { chooseOutdoor(uid) }
        case "stop":
            closeBLE()
            watch = false
            key = ""
            rest = 0
            publish()
        default: break
        }
    }
    private func notice(_ text:String) { send(["key":key,"ble":text]) }
    private func armTimeout(_ message:String) {
        timeout?.cancel()
        timeout = Task { [weak self] in
            do { try await Task.sleep(nanoseconds:20_000_000_000) } catch { return }
            guard let self else { return }
            if self.looking {
                self.central?.stopScan()
                self.looking = false
                if !self.found.isEmpty { return }
            }
            self.closeBLE()
            self.notice(message)
        }
    }
    private func scan() {
        closeBLE()
        looking = true
        if let central { centralManagerDidUpdateState(central) }
        else { central = CBCentralManager(delegate:self,queue:.main) }
    }
    func centralManagerDidUpdateState(_ manager:CBCentralManager) {
        if manager.state == .unknown || manager.state == .resetting { return }
        guard manager.state == .poweredOn else {
            closeBLE()
            notice("Enable Bluetooth and allow BlackBelt access, then scan again.")
            return
        }
        guard looking else { return }
        manager.scanForPeripherals(withServices:[service])
        notice("Looking for heart rate sensors…")
        armTimeout("No sensor found. Enable HR Broadcast in WHOOP and scan again.")
    }
    func centralManager(_ manager:CBCentralManager, didDiscover sensor:CBPeripheral, advertisementData:[String:Any], rssi RSSI:NSNumber) {
        guard looking else { return }
        let uid = sensor.identifier.uuidString
        found[uid] = sensor
        let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String ?? sensor.name ?? "Heart rate sensor"
        send(["key":key,"device":uid,"name":String(name.prefix(48)),"ble":"Choose your WHOOP below."])
    }
    func centralManager(_ manager:CBCentralManager, didConnect sensor:CBPeripheral) {
        if sensor === selected { sensor.discoverServices([service]) }
    }
    func centralManager(_ manager:CBCentralManager, didFailToConnect sensor:CBPeripheral, error:Error?) {
        if sensor === selected { closeBLE(); notice("Could not connect. Scan again.") }
    }
    func centralManager(_ manager:CBCentralManager, didDisconnectPeripheral sensor:CBPeripheral, error:Error?) {
        if sensor === selected { closeBLE(); notice("Signal lost. Scan again.") }
    }
    func peripheral(_ sensor:CBPeripheral, didDiscoverServices error:Error?) {
        guard sensor === selected, let s = sensor.services?.first(where:{$0.uuid == service}) else { return }
        sensor.discoverCharacteristics([measurement], for:s)
    }
    func peripheral(_ sensor:CBPeripheral, didDiscoverCharacteristicsFor s:CBService, error:Error?) {
        guard sensor === selected, let c = s.characteristics?.first(where:{$0.uuid == measurement}) else { return }
        sensor.setNotifyValue(true,for:c)
    }
    func peripheral(_ sensor:CBPeripheral, didUpdateValueFor c:CBCharacteristic, error:Error?) {
        guard sensor === selected, error == nil, c.uuid == measurement, let d = c.value, d.count >= 2 else { return }
        let wide = d[0] & 1 != 0
        guard (!wide || d.count >= 3), d[0] & 6 != 4 else { return }
        let bpm = Int(d[1]) + (wide ? Int(d[2]) * 256 : 0)
        guard (25...250).contains(bpm) else { return }
        timeout?.cancel()
        send(["key":key,"source":"whoop","hr":bpm,"at":Date().timeIntervalSince1970*1000,"ble":"Connected"])
    }
    private func readHealth(_ request:String) {
        guard HKHealthStore.isHealthDataAvailable() else { send(["key":request,"unavailable":true]);return }
        let store = HKHealthStore()
        let types = [HKQuantityType(.restingHeartRate),HKQuantityType(.heartRateVariabilitySDNN)]
        Task {
            do {
                try await store.requestAuthorization(toShare:[], read:Set<HKObjectType>(types))
                for type in types {
                    let predicate = HKQuery.predicateForSamples(withStart:Date().addingTimeInterval(-86400),end:Date())
                    let query = HKSampleQueryDescriptor(predicates:[.quantitySample(type:type,predicate:predicate)],
                        sortDescriptors:[SortDescriptor(\.endDate, order:.reverse)],limit:1)
                    let samples = try await query.result(for:store)
                    let resting = type == types[0]
                    let unit = resting ? HKUnit.count().unitDivided(by:.minute()) : HKUnit.secondUnit(with:.milli)
                    var data:[String:Any] = ["key":request,"metric":resting ? "rhr" : "hrv"]
                    if let sample = samples.first { data["value"] = sample.quantity.doubleValue(for:unit) }
                    send(data)
                }
            } catch { send(["key":request,"unavailable":true]) }
        }
    }
}
