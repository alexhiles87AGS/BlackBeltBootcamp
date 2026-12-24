import SwiftUI
import WidgetKit

@main struct BlackBeltWidgets: WidgetBundle {
    var body: some Widget { HomeWidget(); TrainingLive() }
}

struct HomeEntry: TimelineEntry {
    let date: Date
    var plan: String?
    var steps: Int?
    var updated: Date?
}

struct HomeProvider: TimelineProvider {
    func placeholder(in context: Context) -> HomeEntry { HomeEntry(date: .now, plan: "Upper body", steps: 6480) }
    func getSnapshot(in context: Context, completion: @escaping (HomeEntry) -> Void) {
        completion(context.isPreview ? placeholder(in:context) : read())
    }
    func read() -> HomeEntry {
        let store = UserDefaults(suiteName:"group.uk.bootcamp.athlete")
        let stamp = store?.object(forKey:"stamp") as? Date
        let fresh = (stamp?.timeIntervalSinceNow ?? -86400) > -21600
        return HomeEntry(date:.now, plan:store?.string(forKey:"plan"),
                         steps:fresh ? store?.object(forKey:"steps") as? Int : nil,
                         updated:fresh ? stamp : nil)
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<HomeEntry>) -> Void) {
        completion(Timeline(entries:[read()],policy:.after(.now.addingTimeInterval(1800))))
    }
}
struct HomeCard: View {
    let entry: HomeEntry
    @Environment(\.widgetFamily) var family
    func url(_ key:String) -> URL { URL(string:"blackbeltbootcamp://"+key)! }
    func action(_ key:String, _ label:String, _ icon:String) -> some View {
        Link(destination:url(key)) {
            VStack(spacing:4) {
                Image(systemName:icon).font(.body.bold())
                Text(label).font(.caption2.bold())
            }.frame(maxWidth:.infinity,minHeight:45).background(.white.opacity(0.14),in:RoundedRectangle(cornerRadius:12))
        }
    }
    var body: some View {
        VStack(alignment:.leading,spacing:6) {
            Label("BlackBelt",systemImage:"dumbbell.fill").font(.headline.bold())
            if let plan = entry.plan { Text(plan).font(.caption.bold()).lineLimit(2).privacySensitive() }
            if let steps = entry.steps, let stamp = entry.updated {
                HStack { Text("WHOOP · \(steps) steps");Text(stamp,style:.time) }
                    .font(.caption2).privacySensitive()
            }
            if entry.steps == nil && entry.plan == nil { Text("Open training").font(.subheadline) }
            if family == .systemMedium {
                HStack {
                    action("workout","Train","play.fill")
                    action("scan","Scan","barcode.viewfinder")
                    action("water","Water","drop.fill")
                    action("run","Run","figure.run")
                }
            }
        }.frame(maxWidth:.infinity,alignment:.leading).foregroundStyle(.white)
        .containerBackground(for:.widget) { LinearGradient(colors:[Color(red:0.58,green:0.04,blue:0.19),Color(red:0.22,green:0.05,blue:0.13)],startPoint:.topLeading,endPoint:.bottomTrailing) }
        .widgetURL(url("workout"))
    }
}
struct HomeWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind:"BootcampHome",provider:HomeProvider()){ entry in HomeCard(entry:entry) }
          .configurationDisplayName("Training & activity")
          .description("Choose your details in BlackBelt Profile.")
          .supportedFamilies([.systemSmall,.systemMedium])
    }
}
