# PRD: Pulse check

**Status**: Built, device checks and migration outstanding
**Terms**: see `GLOSSARY.md`: *nudge*, *follow-up*, *metric*, *period*, *log entry*
**Decisions**: `docs/adr/0002-pulse-check-local-scheduling.md`
**Brief**: `prds/Tracker pulse check and 2027 plan view.md`, phase 1
**Date**: 2026-12-31
**Branch**: `012-pulse-check`

## Problem Statement

I log metrics when I remember to open the app, and nothing tells me when one has slipped. A week can go by with no homework time logged, or feedback can quietly stop for a fortnight, and I only notice at the weekly review, too late to do anything about it. I want the app to do part of a coach's job: notice what has slipped, ask me about it at a sensible time, and check back if I say I'll do it.

## Solution

Once a day at 17:30, the app may send one nudge about one metric. It's chosen by simple rules from data the app already has. A nudge about a slipping metric has two buttons. **Yes, tonight** (or **Yes, tomorrow**) asks for a single follow-up at 21:00. **Not this week** silences that metric until Monday. Nudges about good progress have no buttons. Nudges keep arriving even if I don't open the app, because the app schedules the next seven days ahead. Logging against a metric updates the schedule, so I'm never told I've logged nothing after I have.

## User Stories

### Which nudge I get

1. As the user, I want at most one nudge a day, so that nudges stay worth reading.
2. As the user, I want a nudge when a metric has stalled (each of the last two complete weeks under half the average of the four weeks before them), so that I notice a slide before it becomes the new normal. It should stay quiet once this week reaches half my usual, so that I'm not chased when I've already recovered.
3. As the user, I want a nudge from Wednesday onwards when nothing has been logged against a metric this week, so that I still have time to recover the week.
4. As the user, I want a nudge when this week's total has already passed last week's, provided last week's wasn't zero, so that progress gets noticed as well as slippage.
5. As the user, I want a stalled metric to take priority over one with nothing logged yet, and both to take priority over an Ahead nudge, so that the most important message wins.
6. As the user, I want Stalled to wait until a metric has six complete weeks of history and a usual level above zero, so that new or rarely used metrics don't produce nonsense comparisons.
7. As the user, I want average and checklist metrics nudged only when nothing has been logged yet, so that I'm not told an average has "stalled" or is "ahead".
8. As the user, I want only active weekly metrics with nudges switched on to be considered, so that I control which metrics can nudge me.
9. As the user, I want monthly metrics never to be nudged in this version, even with nudges switched on, so that the rules stay about weeks.
10. As the user, I want an Ahead nudge at most once per metric per week, so that a good week isn't celebrated every evening.
11. As the user, I want the same metric not to be nudged two days running when another metric qualifies, so that one metric doesn't take over.
12. As the user, I want ties between metrics on the same rule broken by display order, so that the choice is predictable.
13. As the user, I want each rule to have at least four wordings and never repeat the previous one, so that nudges don't feel canned.
14. As the user, I want the nudge to name the metric as it's named in the app, so that I know exactly what it's about.

### When I get it

15. As the user, I want nudges at 17:30 local time, so that they arrive when I can still act on them that evening.
16. As the user, I want nudges to keep arriving on days I don't open the app, so that the coaching doesn't stop when I'm busy.
17. As the user, I want logging, deleting or syncing an entry to update the upcoming nudges, so that I'm not told I've logged nothing after I have.
18. As the user, I want the upcoming nudges to update when I bring the app to the foreground, after Apple Health has synced, so that health-synced entries count.
19. As the user, I want no second nudge on a day one has already gone out, so that recalculating never doubles up.
20. As the user, I want an Ahead nudge triggered by an evening log to wait for the next 17:30 rather than arrive straight away, so that nudges always come at the same time.
21. As the user, I want my timer reminders to keep working exactly as now, so that pulse check doesn't break timing.

### Answering

22. As the user, I want **Yes, tonight** on a Nothing yet nudge to schedule one follow-up at 21:00 that day, so that I'm reminded at the point I said I'd do it.
23. As the user, I want **Yes, tomorrow** on a Stalled nudge to schedule one follow-up at 21:00 the next day, so that the promise matches the follow-up.
24. As the user, I want no follow-up if I answer **Yes, tonight** after 21:00, so that I'm not reminded about a moment that has passed.
25. As the user, I want logging against the metric to cancel its pending follow-up, so that I'm not chased after I've done it.
26. As the user, I want **Not this week** to silence every rule for that metric until Monday, so that I can say "not now" and mean it.
27. As the user, I want follow-ups not to count towards the daily limit, so that saying yes doesn't cost me the next day's nudge.
28. As the user, I want the follow-up to have a few rotating wordings and no buttons, so that it's a gentle check rather than another decision.
29. As the user, I want both buttons to work whether the app is closed, in the background or open, so that I can answer from the lock screen.
30. As the user, I want tapping a nudge or a follow-up, or either button, to open the screen where that metric is logged: its checklist, or the dashboard for other types, so that I can log straight away.
31. As the user, I want Milestone and Ahead nudges to have no buttons, so that good news doesn't ask for anything.

### Permission, history and modes

32. As the user, I want to be asked for notification permission the first time a metric with nudges on exists, so that I'm not asked for nothing.
33. As the user, I want the app to work exactly as now if I deny permission, so that pulse check is optional.
34. As the user, I want every nudge that goes out, and my answer, kept in history, so that later Claude-chosen nudges can learn from what I respond to.
35. As the user, I want history writes to work offline and to be safe to repeat, so that no history is lost or duplicated.
36. As the user, I want ignored nudges recorded with no answer, so that history shows which nudges get swiped away.
37. As the user, I want pulse check to work in local mode against the mock data, so that I can try it without Supabase.
38. As the user, I want to switch nudges on for a metric in the database, so that the app gains no new settings screens.

## Implementation Decisions

### Modules

- **Pulse check planner (new, pure, deep).** This is the only module the tests target. It has two entry points:
  - `planNudges(input) → PlannedNudge[]`. The input is the metrics, their entries, the nudge state and the current time. Days and weeks use the device's timezone, like the rest of the app. It returns the nudges for today (unless today's has already gone out) and the next six days, each as if nothing more gets logged. Inside it are the four rules, their priority, eligibility (active, weekly, nudges on, and the type limits), the daily limit, silencing, the two-days-running rule, display-order tie-breaks, once-per-period for Ahead, and wording rotation. It doesn't import React Native or Expo.
  - `applyAnswer(state, answer, now) → { state, followUp | null }`. It handles **Yes, tonight**, **Yes, tomorrow** and **Not this week**, including the cut-off after 21:00. Also an "entry logged" event, which cancels that metric's follow-up.
  - Internally the rules are pure functions that return a `NudgeProposal`, and a separate selection step applies the limits. Choosing is kept apart from delivering, so Claude can replace the rules later.

```ts
interface NudgeProposal {
  metricId: string | null; // null for why nudges (phase 5)
  goalId: string | null; // null until goals exist (phase 3)
  rule: 'stalled' | 'nothing_yet' | 'milestone' | 'ahead' | 'why';
  facts: Record<string, number | string>; // e.g. thisWeek, lastWeek, usual
  message: string;
  actions: ('yes' | 'not_this_week')[];
  sendAt: string; // ISO-8601
  source: 'rules' | 'claude';
}
```

- **Nudge state (new, device).** Kept in MMKV in its own namespace:
  - the nudges that have gone out (date, metric, rule, wording index)
  - pending planned nudges, not yet written to history
  - silences (metric id and when the silence ends, the next Monday at 00:00 local)
  - the last wording sent for each rule and for the follow-up
  - which Ahead nudges have gone out, by metric and period
  - the pending follow-up
- **Nudge delivery (new, thin adapter over `expo-notifications`).**
  - Replaces every scheduled notification with the pulse-check identifier prefix, and nothing else, so timer reminders are left alone.
  - Registers two notification categories: one with **Yes, tonight** and **Not this week**, one with **Yes, tomorrow** and **Not this week**. Both actions bring the app to the foreground, because answering without opening the app isn't reliable in SDK 51 once the app has been killed.
  - Handles the notification response on cold start and while the app is running.
  - Requests permission the first time it plans with at least one metric that has nudges on. If permission is denied, it does nothing.
- **Recalculation.** Recalculation runs after an entry is added or deleted through the log-entry service, after the offline queue finishes uploading, and on foreground after health sync finishes.
  - The health sync hook gains an `onSynced` callback. It fires after sync finishes, and also if sync fails or Health isn't available.
  - Recalculations are debounced so that several triggers close together run once.
- **Nudge history writer.** When a nudge's send time has passed, or the user answers, it writes a `nudges` row.
  - Writes are upserts on an id generated on the device, so they work offline and are safe to repeat.
  - In local mode the rows go to `localDb`.
  - Writes happen on the next foreground or on an answer, so rows land late (see ADR 0002).
- **Navigation.** A notification or action response opens the screen where that metric is logged: its checklist, or the dashboard for other types. The log screen can't add entries.

### Constants

- The nudge time (17:30) and the follow-up time (21:00) are each one constant in code.
- The wordings live in code: at least four for each Phase 1 rule and about four for the follow-up. They're built around the metric's stored name.
- Milestone needs yearly totals, so it isn't built until Phase 3. The planner's priority order and type already allow for it.

### Schema (run by hand in Supabase; update `schema.sql`)

- `metrics.nudges_enabled BOOLEAN NOT NULL DEFAULT false`. Set in the database only, like `status`.
- A new `nudges` table:
  - `id` (uuid, generated on the device, primary key)
  - `metric_id` (uuid, nullable, foreign key to `metrics`)
  - `goal_id` (uuid, nullable, no foreign key until Phase 3)
  - `rule` (text)
  - `facts` (jsonb)
  - `message` (text)
  - `actions` (text[])
  - `send_at` (timestamptz)
  - `source` (text)
  - `response` (text, nullable: `yes` or `not_this_week`)
  - `responded_at` (timestamptz, nullable)
  - `created_at`
- Until Phase 2's lockdown the table can be read with the anon key. That's accepted because Phase 1 stores no financial figures.

### Definitions used by the rules

- A week runs from Monday 00:00 to the next Monday 00:00 in the user's timezone, using the existing period logic.
- A "complete week" is one that has ended.
- "Usual" for Stalled is the average of the four complete weeks before the last two.
- A metric's weekly value is the existing period value for its type: sum, count or average.
- "Nothing yet" means no log entries in the current week.

## Testing Decisions

- **A good test** puts metrics, entries, state and the time into `planNudges` or `applyAnswer` and checks what comes out: which nudges, on which days, at what time, about which metric, with which buttons. Tests never call an individual rule or the selection step directly, so those can be restructured freely.
- **Runner.** Vitest at the repo root, with an `npm test` script, so that `CLAUDE.md`'s `npm test && npm run lint` works. Only the pure planner is tested, with no React Native test setup.
- **What the tests cover:**
  - each rule firing and not firing
  - priority when several rules or metrics match
  - week boundaries, including entries just before and after Monday 00:00 and around the clocks changing
  - the Wednesday start for Nothing yet
  - Stalled's six-week and zero-average guards
  - the type limits for average and checklist metrics
  - monthly, inactive and nudges-off metrics being ignored
  - the daily limit
  - the two-days-running rule
  - once-per-week Ahead
  - silencing until Monday
  - wording rotation across the 7-day plan and against the last wording sent
  - no new nudge for today once today's has gone out
  - logging cancelling a pending Nothing yet nudge and its follow-up
  - the follow-up day and time for each button, including the cut-off after 21:00
- **Prior art.** `server/test/aggregate.test.ts` and `periods.test.ts`, which already import app code from `src/utils` and pin a timezone and fixed dates. Reuse the style of their `entry` and `metricRow` helpers.
- **Manual checks on a device before merging:**
  - both buttons work with the app closed, in the background and open
  - permission denied leaves the app as it is now
  - timer reminders still fire
  - a log removes that day's pending Nothing yet nudge
  - offline answers reach `nudges` once back online
  - local mode works

## Out of Scope

- **Later phases of the brief:** Milestone nudges (Phase 3), the database lockdown (Phase 2), goals and targets (Phase 3), the plan view (Phase 4), why nudges (Phase 5), and Claude-chosen nudges with remote push.
- **No new settings or ritual:** no in-app setting for nudges or nudge times, no weekly commitments, streaks or points.
- **No monthly metrics:** they aren't nudged in this version.

## Further Notes

- The brief said "21:00 that day" for both buttons. This spec settles that Stalled's **Yes, tomorrow** follows up the next day.
- The planner works out values from the metric's type, so Milestone and the yearly timeframe can be added in Phase 3 without changing the delivery code.
- After the migration, switch `nudges_enabled` on for the chosen metrics in Supabase. Leaving the Apple Health metrics off is recommended, because a nudge can't make the sync log anything.
