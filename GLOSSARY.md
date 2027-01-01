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
One week (Monday to Monday), month (1st to 1st) or year (1 January to 1 January) in the user's timezone, matching the metric's timeframe.
_Avoid_: Window, interval

**Log entry**:
One recorded value against a metric at a point in time.
_Avoid_: Log, record, event

**Session**:
One run of a timer, from start to stop, on a timed or pomodoro metric.
_Avoid_: Run, interval

**Goal**:
Something the user aims for in a given year, with their reason for it. A goal groups metrics; it isn't one.
_Avoid_: Objective, aim

**Target**:
The value a metric aims for in each of its periods; for a yearly metric, by the end of the year. Quarter-end targets are interim targets for a yearly metric.
_Avoid_: Goal

**Pace**:
The running total a yearly metric should have reached by today to be on course for its target.
_Avoid_: Schedule, expected progress

**Milestone**:
Each 10% of a yearly metric's target, up to 100%.
_Avoid_: Checkpoint, quarter-end target

**Nudge**:
A notification that prompts the user about one metric or goal. At most one goes out a day.
_Avoid_: Reminder, alert, pulse check

**Why nudge**:
A nudge that connects a goal to the user's own reason for it, rather than asking for action.
_Avoid_: Motivation, quote

**Follow-up**:
A single later reminder the user asks for by answering "yes" to a nudge. It isn't a nudge and doesn't count towards the daily limit.
_Avoid_: Second nudge, reminder

**Pomodoro**:
One complete 25-minute stretch within a session. A session holds zero or more pomodoros; time beyond the last complete one doesn't count.
_Avoid_: Block, tomato, sprint
