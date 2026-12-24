import SwiftUI
import WidgetKit
import ActivityKit

private struct RestClock: View {
    let state: SessionAttributes.ContentState
    var body: some View {
        if let until = state.until, until > Date.now {
            Text(timerInterval: Date.now...until, countsDown: true, showsHours: true)
                .monospacedDigit().frame(width: 64)
        } else if state.paused > 0 {
            Text("Ⅱ \(state.paused)s").monospacedDigit()
        } else {
            Text("\(state.done)/\(state.total)").monospacedDigit()
        }
    }
}
@main struct TrainingLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SessionAttributes.self) { ctx in
            HStack {
                Image(systemName: "figure.strengthtraining.traditional").font(.title2)
                VStack(alignment: .leading, spacing: 6) {
                    Text("BlackBelt  •  \(ctx.state.done) of \(ctx.state.total) exercises").font(.subheadline.bold())
                    ProgressView(value: Double(ctx.state.done), total: Double(max(ctx.state.total,1))).tint(.pink)
                }
                RestClock(state: ctx.state).font(.headline)
            }.padding().activityBackgroundTint(.black).foregroundStyle(.white)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Label("BlackBelt", systemImage: "dumbbell.fill") }
                DynamicIslandExpandedRegion(.trailing) { RestClock(state: ctx.state) }
                DynamicIslandExpandedRegion(.bottom) {
                    ProgressView(value: Double(ctx.state.done), total: Double(max(1,ctx.state.total))) {
                        Text("\(ctx.state.done) of \(ctx.state.total) exercises")
                    }.tint(.pink)
                }
            } compactLeading: {
                Image(systemName: "dumbbell.fill").foregroundStyle(.pink)
            } compactTrailing: {
                RestClock(state: ctx.state)
            } minimal: {
                Image(systemName: ctx.state.until == nil ? "dumbbell.fill" : "timer")
            }
        }
    }
}
