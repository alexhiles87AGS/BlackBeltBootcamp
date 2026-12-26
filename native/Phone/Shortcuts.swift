import SwiftUI
import WidgetKit

extension Notification.Name {
    static let runner53 = Notification.Name("runner53")
}
@MainActor extension Device {
    func shortcut(_ url:URL) {
        guard url.scheme == "blackbeltbootcamp",let key = url.host,
              ["workout","scan","water","run"].contains(key) else {return}
        pending = key
        deliver()
    }
    func deliver() {
        guard let key = pending, account != nil, web != nil, UIApplication.shared.applicationState == .active else {return}
        pending = nil
        send(["shortcut":key])
    }
    func home(_ p:[String:Any]) {
        let group = UserDefaults(suiteName:"group.uk.bootcamp.athlete")
        func clear() {
            for key in ["plan","steps","stamp","profile"] { group?.removeObject(forKey:key) }
            NotificationCenter.default.post(name:.runner53,object:nil)
        }
        if p["logout"] != nil {
            clear(); account = nil; pending = nil; allowSteps = false
        } else if let id = p["widget"] as? String, UUID(uuidString:id) != nil {
            if group?.string(forKey:"profile") != id { clear() }
            account = id
            group?.set(id,forKey:"profile")
            allowSteps = p["allowSteps"] as? Bool == true
            if !allowSteps { group?.removeObject(forKey:"steps");group?.removeObject(forKey:"stamp") }
            if p["showPlan"] as? Bool == true {
                let title = p["next"] as? String ?? ""
                group?.set(title.isEmpty ? "No upcoming workout" : title,forKey:"plan")
            } else { group?.removeObject(forKey:"plan") }
            deliver()
        } else if let owner = p["cycleOwner"] as? String, owner == account, allowSteps, let steps = p["steps"] as? Int {
            if steps >= 0 { group?.set(steps,forKey:"steps");group?.set(Date(),forKey:"stamp") }
            else { group?.removeObject(forKey:"steps");group?.removeObject(forKey:"stamp") }
        } else if let id = p["history56"] as? String, id == account {
            RunTracker().load(id); return
        } else if p["run53"] != nil, let account {
            outdoorRequest = p
            NotificationCenter.default.post(name:.runner53,object:account)
            return
        } else { return }
        WidgetCenter.shared.reloadTimelines(ofKind:"BootcampHome")
    }
}
