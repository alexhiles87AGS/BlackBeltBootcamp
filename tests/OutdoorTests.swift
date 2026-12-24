import Foundation
import CoreLocation

@main
struct OutdoorTests {
    static func fix(_ metres:Double,_ time:Double,accuracy:Double = 5) -> CLLocation {
        CLLocation(coordinate:.init(latitude:0,longitude:metres/111319.49), altitude:0,
                   horizontalAccuracy:accuracy, verticalAccuracy:5, timestamp:Date(timeIntervalSince1970:time))
    }
    static func main() throws {
        let old = RunRecord(seconds:360,metres:1000,splits:[360])
        let legacy = try JSONEncoder().encode(old)
        let restored = try JSONDecoder().decode(RunRecord.self,from:legacy)
        precondition(restored.kind == .run && restored.pace == 360 && restored.stats == nil)
        var golf = RunRecord(stats:OutdoorStats(kind:.golf,maxHR:200))
        let a = fix(0,0), b = fix(10,8), c = fix(60,18)
        precondition(golf.append(a,from:nil,elapsed:0))
        precondition(golf.append(b,from:a,elapsed:8))
        golf.stats?.riding = true
        precondition(golf.append(c,from:b,elapsed:18))
        precondition(abs(golf.walking-10)<0.1 && abs(golf.metres-60)<0.1)
        precondition(!golf.append(fix(70,22,accuracy:40),from:c,elapsed:22))
        precondition(!golf.append(fix(170,19),from:c,elapsed:19))
        precondition(golf.append(fix(300,60),from:c,elapsed:60))
        precondition(golf.tracks.count == 2 && abs(golf.metres-60)<0.1)
        var walk = RunRecord(stats:OutdoorStats(kind:.walk,maxHR:200))
        var prior:CLLocation?
        for n in 0...102 {
            let point = fix(Double(n*10),Double(n*8))
            precondition(walk.append(point,from:prior,elapsed:Double(n*8)))
            prior = point
        }
        precondition(walk.splits.count == 1 && abs(walk.splits[0]-800)<1)
        precondition(walk.stats?.markers.count == 1)
        walk.stats?.record(150,previous:nil,interval:0)
        walk.stats?.record(170,previous:150,interval:2)
        walk.stats?.record(160,previous:170,interval:20)
        let data = try JSONEncoder().encode([walk,golf,old])
        let decoded = try JSONDecoder().decode([RunRecord].self,from:data)
        precondition(decoded.map { $0.kind } == [.walk,.golf,.run])
        precondition(decoded[0].stats?.average == 160 && decoded[0].stats?.peak == 170)
        precondition(decoded[0].stats?.zoneTime == [0,0,2,0,0])
        print("PASS outdoor history, GPS filters, golf travel, splits and heart rate zones")
    }
}
