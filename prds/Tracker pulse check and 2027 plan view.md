# Tracker: pulse check and 2027 plan view

31 Dec 2026 · @Danny

## Purpose

Extend the Tracker app so it keeps its one user engaged with his 2027 plan all year. It should do part of a coach’s job: notice what has slipped, ask about it, and check back.

The app succeeds if:

- nudges lead to logging, rather than being swiped away
- progress against every goal can be read in a few seconds
- it adds no new planning structure or weekly ritual

This brief leaves out personal targets and financial figures because the repo is public. Keep them in the database, never in code, seed files or specs.

## Scope and build order

Build one phase at a time, each as its own spec and pull request. The pulse check comes first because it tests the riskiest assumption: that nudges get answered.

1. **Pulse check:** rule-based local notifications with two answer buttons
2. **Database lockdown:** required before any financial data or targets are stored
3. **Goals and metrics:** goals, targets, yearly metrics and a grouped metrics screen
4. **Plan view:** one screen showing progress against each goal
5. **Why nudges:** a weekly Claude-written reminder of why a goal matters
6. **Claude-chosen metric nudges:** a later stage, not part of this build

**Out of scope:** weekly commitments, a say-do ratio, monthly reviews, streaks, points, elaborate visual themes, editing goals in the app, and showing strategic projects.

## Phase 1: Pulse check

The app sends at most one nudge a day, chosen by simple rules from data it already has.

### Rules

When several rules match, send the highest in this table.

| Priority | Rule | Fires when | Example |
| --- | --- | --- | --- |
| 1 | Stalled | Each of the last two complete weeks is under half the average of the four weeks before them, and this week hasn't reached half of it yet | “No feedback given in two weeks. Who could you give some to tomorrow?” |
| 2 | Nothing yet | Nothing logged this week, Wednesday onwards | “You haven’t logged any homework time this week. Can you make time after work tonight?” |
| 3 | Milestone | A yearly total passes a set mark (needs phase 3) | “You’ve invested £X this year already. Great progress.” |
| 4 | Ahead | This week’s total has passed last week’s, and last week’s wasn’t zero | “You’ve logged more reading time this week than last week already!” |

- Only active weekly metrics with nudges switched on are considered. Add a `nudges_enabled` column to `metrics`, default false, set in the database as `status` is today.
- Average metrics only use Nothing yet. So do checklists.
- Milestone and Ahead fire once per metric per period.
- Don’t nudge the same metric two days running if another one qualifies.
- Each rule has at least four wordings, and the same wording is never used twice in a row.

### Answers

Stalled and Nothing yet carry two buttons:

- **Yes, tonight** (Stalled: **Yes, tomorrow**) schedules one follow-up at 21:00 that day (Stalled: the next day). No follow-up if answered after 21:00. Logging against the metric cancels it.
- **Not this week** silences that metric until Monday.

The follow-up doesn’t count towards the daily limit. Milestone and Ahead have no buttons.

### Scheduling

- Nudges go out at 17:30 local time, as one constant in code.
- Schedule the next seven days ahead, assuming nothing more gets logged. This keeps nudges coming if the app isn’t opened.
- Recalculate when the app comes to the foreground, and after any entry is added, deleted or synced from the offline queue.
- On foreground, recalculate after Apple Health sync finishes. `useHealthSync` doesn’t expose completion today.
- Recalculating replaces pending pulse check notifications only. Give them their own identifier prefix so timer reminders are untouched.
- If today’s nudge has already gone out, don’t schedule another for today.

### Structure

Keep choosing a nudge separate from delivering it, so Claude can replace the rules later. The rules are pure functions that return this shape:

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

A separate step applies the daily limit and silencing, then schedules the notification.

### Nudge history

Store sent nudges and answers in a new Supabase `nudges` table: the proposal fields, `response` and `responded_at`. Hold pending nudges on the device, and write a row once the send time has passed or the user answers. Writes must work offline and be safe to repeat.

### Done when

- Unit tests cover each rule, its priority, week boundaries and the Wednesday start.
- Logging a metric removes any pending “nothing logged” nudge and follow-up for it.
- Both buttons work when the app is closed, in the background and open.
- With notification permission denied, the app works as it does now.
- Existing timer reminders still fire.

## Phase 2: Database lockdown

Only the owner’s devices and the Metrics API may read or write the data. Today anyone who extracts the key from the app can read every row.

`prds/009-db-lockdown.md` sets out the problem, constraints and three options. Settle its open questions with the user before writing code.

**Done when:**

- a request using only the anon key can’t read or write `metrics`, `log_entries` or `nudges`
- existing data is still there after reinstalling the app
- offline logging and the Metrics API still work

## Phase 3: Goals and metrics

Metrics gain a goal, a target and support for yearly progress. The metrics screen is then grouped by goal.

### Goals and their metrics

| Goal | Metrics | What the metric needs |
| --- | --- | --- |
| Finances | Savings, mortgage overpayment | Yearly total, any amount |
| Career | One user count, two percentages | Latest value |
| Family | Homework time; one count to be defined | Weekly total; to be confirmed |
| Thinking | Meditation (provisional) | Weekly total |
| Communication | Feedback given (provisional) | Weekly total |
| Creative | Music time, EPs released | Weekly total; yearly total |

### Data model

- **`goals` table:** name, year, display order and the user’s own reason for the goal (\`why\`).
- **On `metrics`:** an optional goal, an optional target, and optional quarter-end targets for metrics that ramp up unevenly.
- **Yearly timeframe:** 1 January to 1 January in the user’s timezone, added to weekly and monthly.
- **`latest` metric type:** its value is the most recent entry, not a sum or average. It carries forward into periods with no entry.
- **Zero values:** `log_entries` only accepts values above 0, so a percentage can’t be logged as 0. Allow it for `latest` metrics.

Goals and targets are set in the database, not in the app.

### Metrics screen

- Group metrics into sections by goal, in goal order. Those without a goal go last, under “Other”.
- Remove the add button and move “Add metric” to Settings. Update the empty-state text, which mentions the button.
- Let yearly totals and `latest` metrics take a typed amount. The current button always adds 1.
- Keep the existing cards, timers and log screens.

### Metrics API

- Support the yearly timeframe and `latest` type.
- Return each metric’s goal and target, so the Obsidian scoreboard can read everything from here.
- Keep existing fields unchanged.

### Done when

- App and API return the same value for every metric type and timeframe.
- Existing metrics and entries are unchanged after the migration.
- The Milestone rule works on yearly totals.

## Phase 4: Plan view

A read-only home screen shows every 2027 goal and its progress. It’s a cut-down version of the Obsidian scoreboard, and the metrics screen is one tap away.

- One card per goal, with a progress bar for each metric.
- **Weekly metrics** show this week against the weekly target.
- **Yearly metrics** show progress against the target, with a marker for where it should be today. Use quarter-end targets where set, otherwise an even pace through the year.
- **Metrics without a target** show the value with no bar.
- Tapping a goal opens the metrics screen at that section.
- Behind pace is shown plainly, without alarm colours or guilt-inducing copy.

**Done when:**

- all six goals can be scanned with little or no scrolling on the user’s phone
- the screen shows cached values offline
- nothing can be edited from it

## Phase 5: Why nudges

Once a week, the user gets a short message, written by Claude, that connects a goal to the reason he set it. Metric nudges ask for action; these explain why the action is worth it.

Examples of the intended message:

- “Keeping your thinking sharp will make you more effective and valuable at work, and prolong your career.”
- “The work you are doing on communication will pay off in more influence, more confidence and more freedom.”

### Content

- Claude works from the `why` the user wrote for each goal. It may rephrase or develop that reason, but not invent a new one.
- A goal with no `why` gets no message.
- Where there is recent progress, link the reason to it: “Three deep work sessions this week. This is the thinking that keeps you valuable.”
- Only claim effort the data shows. “The work you are doing” needs recent entries for that goal; otherwise use wording that doesn’t assume any.
- One or two sentences, direct and specific, with no exclamation marks or generic motivational phrases.

### Generation

- A monthly job on the existing Vercel server asks Claude for a batch of messages per goal and stores them in Supabase. The API key stays on the server.
- Each message is stored as either “any time” or “needs recent progress”. Where a message includes a figure, Claude leaves a placeholder and the app fills it in.
- Claude is given earlier messages so it doesn’t repeat them.
- The app schedules stored messages as local notifications. This avoids needing remote push for this phase.

### Timing

- Send one a week, on Monday at 08:00. It counts as that day’s nudge.
- Rotate through the goals, and never use the same message twice.
- These messages have no buttons. Tapping one opens that goal in the plan view.

### Done when

- Every message can be traced to a `why` the user wrote.
- No message claims progress when the goal has no recent entries.
- If the monthly job fails, unused messages are sent; if none are left, nothing is sent.
- Why nudges are recorded in the `nudges` table with rule `why`.

## Later: Claude-chosen metric nudges

Don’t build this yet. It explains why phase 1 separates choosing from delivering, and why it keeps a history.

- A daily job on the existing Vercel server gives Claude the week’s figures, recent nudges and the user’s answers. Claude returns a `NudgeProposal`, or nothing.
- Code calculates every figure and enforces the daily limit, silencing and send times.
- Delivery moves to remote push, which needs a paid Apple Developer account.
- If the job fails, the rules choose the nudge.
- Calendar and daily-note access is a separate decision for the user. Without that context, Claude is unlikely to do much better than the rules.

## Existing code and constraints

- **Stack:** React Native 0.74.5, Expo SDK 51, Supabase, TanStack Query, Zustand and MMKV. The Metrics API is Express on Vercel, in `server/`.
- **Notifications:** `expo-notifications` is already installed. Follow the patterns in `src/services/timerNotifications.ts`.
- **Logging:** all entries go through `src/services/logEntries.ts`, and offline entries upload through `src/services/syncQueue.ts`. These are the places to trigger a recalculation.
- **Periods:** `src/utils/periods.ts` and `server/src/periods.ts` implement the same logic separately, with a test that compares them. Change both.
- **Local mode:** every feature must also work with the mock data in `src/services/localDb.ts`.
- **Tests:** the app has no test runner. `CLAUDE.md` mentions `npm test`, but only `server/` has that script. Add a runner for the rule tests.
- **Migrations:** schema changes are run by hand in Supabase. Supply the SQL and update `specs/001-habit-metric-tracker/contracts/schema.sql`.
- **Language:** `GLOSSARY.md` says not to call a metric a “goal”. Add entries for goal, target and nudge.
- **Source of truth:** Tracker holds all metric values. The Obsidian scoreboard should read them from the API and stop taking manual entries.

## Open questions

**Before phase 1**

- Which metrics should have nudges switched on?
- Do 17:30 for nudges and 21:00 for follow-ups suit the user’s evenings?

**Before phase 2**

- Which lockdown option in `prds/009-db-lockdown.md` should be used?

**Before phase 3**

- What is the second Family metric, and is its target weekly or yearly?
- What should measure Thinking and Communication? Meditation and feedback are placeholders.
- Which yearly amounts count as milestones?

**Before phase 5**

- What is the user’s reason for each goal, in his own words?
