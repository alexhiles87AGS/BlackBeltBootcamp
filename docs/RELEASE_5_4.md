# BlackBelt 5.4

## Design review checklist

Each tick records an implemented change. Fixture tests use simulated accounts. The comparison with the approved three-screen board was visual. The automated composition check remains open.

- [x] F1 Separate attendance from the number of sets logged on Today and Progress.
- [x] F2 Confirm early completion and retain edited rows in the workout draft for Undo.
- [x] F3 Make Log set the main action and promote review at the end.
- [x] F4 Show each exercise, its logged values, partial or skipped status and an Edit action.
- [x] F5 Open the calendar on the selected weekday and announce session status.
- [x] F6 Group secondary controls in Set options and keep the rest timer and logging button anchored.
- [x] F7 Use consistent destination names across the main navigation and shortcuts.
- [x] F8 Open Progress on the saved lift and date.
- [x] F9 Show days since training each muscle.
- [x] F10 Focus invalid reps and put the minimum beside the entry.
- [x] F11 Explain the estimated maximum, lift selector and chart lines.
- [x] F12 Chart the best daily set by estimated one-rep maximum.
- [x] F13 Show volume and sets before export.
- [x] F14 Increase calendar legend text and day targets.
- [x] F15 Increase exercise picker label sizes.
- [x] F16 Use UK dates and singular or plural units in Progress.
- [x] F17 Improve spoken dates and session counts on the week strip.
- [x] F18 Keep the review prompt short, for example “5 sets left”.

## Outdoor tracking

- [x] Run, walk and golf with GPS route history on the iPhone.
- [x] Separate walking distance from buggy travel in golf. Switch modes manually.
- [x] Show heart rate when a sensor is connected, kilometre splits for runs and walks, and route summaries.
- [x] Test older history, GPS filtering, splits, heart rate zones and golf distances using simulated data.

## Release checks

- [x] Local type checks, automated tests and production bundle.
- [x] Simulated workout, coach assignment and live sensor flows.
- [x] Check the Log set position and duplicate partial count after correction.
- [ ] Confirm Netlify production deployment.
- [ ] Confirm signed TestFlight upload and Apple processing.
- [ ] Field-test GPS with a locked iPhone and paired sensors.
