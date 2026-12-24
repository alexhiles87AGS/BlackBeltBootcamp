import ActivityKit
import Foundation
struct SessionAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let done: Int
        let total: Int
        let until: Date?
        let paused: Int
    }
    let session: String
}
