# Pulse check nudges are scheduled on the device, seven days ahead

Nudges are local notifications that the app schedules for the next seven days, each one chosen as if nothing more gets logged. Each time the app recalculates, it replaces them. A server could instead choose and push each day's nudge using fresh data, but that needs remote push, and so a paid Apple Developer account, plus a daily server job. Scheduling ahead keeps nudges coming when the app isn't opened, with no new infrastructure.

## Consequences

- A nudge can be out of date. If something gets logged on another device, or the app isn't opened, it may report "nothing logged" when that's no longer true. Opening the app, or any log, entry change or sync, corrects the schedule.
- Ahead can never be scheduled ahead, because it needs new logging. It only goes out at the next 17:30 after the app has seen that log.
- The device only learns that a nudge went out when the app next opens, so rows in the `nudges` table are written late.
- Rules choose and a separate step delivers, so moving to Claude-chosen nudges with remote push later swaps the delivery, not the rules.
