# 02: First nudge: Nothing yet

**What to build:** The first nudge, end to end. For an active weekly metric with nudges switched on, from Wednesday onwards, if nothing has been logged this week, the user gets one nudge at 17:30 naming the metric. The app schedules the next seven days on the device, each as if nothing more gets logged (ADR 0002). Adding, deleting or uploading an entry (from the offline queue), or bringing the app to the foreground, recalculates and replaces only the pulse check notifications. Tapping the nudge opens the screen where that metric is logged: its checklist, or the dashboard for other types. There are no buttons yet. Spec: `prds/012-pulse-check.md`.

**Blocked by:** 01: Shared period value and root test runner

**Status:** done

- [x] Migration SQL adds `metrics.nudges_enabled BOOLEAN NOT NULL DEFAULT false`, and `schema.sql` is updated
- [x] A pure planner, `planNudges`, takes metrics, entries, nudge state and the current time, and returns the planned nudges for today (unless today's has already gone out) and the next six days
- [x] Only active, weekly metrics with nudges switched on are considered; monthly ones are ignored
- [x] At most one nudge a day. Ties go to the lowest display order. The same metric isn't nudged two days running if another one qualifies
- [x] At least four wordings for this rule, and the previous one is never repeated, compared against the last one sent and the day before in the plan
- [x] Nudges are scheduled at 17:30 local time (one constant) under their own identifier prefix. Timer reminders still fire
- [x] Notification permission is requested the first time a metric with nudges on exists. If it's denied, the app works as before
- [x] Logging against a metric removes its pending Nothing yet nudge
- [x] Works in local mode with the mock data
- [x] Vitest tests cover: the Wednesday start, week boundaries around Monday 00:00 and the clocks changing, the daily limit, the two-days-running rule, display-order tie-breaks, ineligible metrics, wording rotation, and no second nudge today
