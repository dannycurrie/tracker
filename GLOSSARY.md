# Tracker

A personal habit tracker. The user defines metrics and logs against them, and each metric rolls its entries up into a value per period.

## Language

**Metric**:
A thing the user tracks, with a type that decides how entries are made and rolled up, and a timeframe.
_Avoid_: Habit, goal

**Inactive metric**:
A metric the user has stopped tracking. It's hidden from the app, but its entries are kept.
_Avoid_: Archived, deleted, hidden

**Period**:
One week (Monday to Monday) or one month (1st to 1st) in the user's timezone, matching the metric's timeframe.
_Avoid_: Window, interval

**Log entry**:
One recorded value against a metric at a point in time.
_Avoid_: Log, record, event

**Session**:
One run of a timer, from start to stop, on a timed or pomodoro metric.
_Avoid_: Run, interval

**Pomodoro**:
One complete 25-minute stretch within a session. A session holds zero or more pomodoros; time beyond the last complete one doesn't count.
_Avoid_: Block, tomato, sprint
