# PRD: Pomodoro metric

**Status**: Implemented on `010-pomodoro-metric`, 2026-12-05. Enum migration not yet run on Supabase.
**Terms**: see `GLOSSARY.md`: *session* and *pomodoro*.
**Decisions**: `docs/adr/0001-pomodoro-entries-store-count.md`
**Date**: 2026-12-05
**Branch**: `010-pomodoro-metric`

## Summary

A new metric type, `pomodoro`. It works like a `timed` metric: the user starts a timer and stops it later. On stop, the app counts the **pomodoros** in the session (complete 25-minute stretches) and logs that count. Minutes beyond the last complete pomodoro are dropped.

| Session length | Pomodoros logged |
|---|---|
| 17 min | 0 (nothing logged) |
| 25 min | 1 |
| 32 min | 1 |
| 49 min 59 s | 1 |
| 50 min | 2 |
| 92 min | 3 |

The dashboard card shows the number of pomodoros in the current period, e.g. `6 pomodoros`.

## Goals

- Track focused work in pomodoros, without the user doing the maths.
- Count only complete pomodoros, so a session abandoned partway through one doesn't count it.
- Reuse the timer the app already has: running state that survives restarts, reminder notifications, offline queueing.

## Non-goals

- **Break timers.** The app doesn't run or enforce the 5-minute short break or the long break. The user stops the timer when they stop working.
- **Pause and resume.** A pause would just be stop, then start again. Each session is counted separately, so leftover minutes from two sessions never add up to one block.
- **Configurable length.** It's always 25 minutes. A per-metric length could be added later as a column that applies only from then on (see ADR 0001).
- **A cap on pomodoros per session.** A forgotten timer logs every pomodoro it ran for. The user deletes the entry from the log screen, as with `timed` today.
- **Turning existing `timed` metrics into pomodoro metrics,** or the other way round.

## Behaviour

### Creating the metric

- `AddMetricScreen` gets a fourth option, **Pomodoro**, after Timed. Helper text: *"Start a timer and stop it when you're done. Each complete 25 minutes counts as one pomodoro."*
- Weekly and monthly timeframes work as they do for the other types.

### Running the timer

- The card uses `TimerControl`, the same component as `timed`. Its behaviour is picked by `metric.type`. Start, stop, `timerStore` and notification wiring stay shared, so timer fixes reach both types. Only the stop handler, the running subtitle and the notification differ.
- While the timer runs, the card shows the elapsed time large (`32:10`), with `1 pomodoro · 17:50 to next` underneath.
- The running timer is stored in `timerStore` (MMKV) as it is now, so it survives the app being killed.

### Stopping the timer

- `pomodoros = countPomodoros(elapsedMs)`, a pure function: `Math.floor(elapsedMs / (25 * 60_000))`. The count uses milliseconds, not rounded minutes, so 24:59 counts as 0 and 25:00 as 1.
- If `pomodoros >= 1`, insert one log entry with `value = pomodoros` and `session_start_at = startedAt`. This uses the same `insertLogEntry` path as `timed`, so it gets the offline queue for free.
- If `pomodoros === 0`, log nothing. `log_entries.value` has a `CHECK (value > 0)` constraint anyway. Show inline text on the card under the Start button ("17 min, so no pomodoro logged"), which fades after about 4 seconds, so a stop that logs nothing doesn't look like a bug. It's not a modal, there's no new dependency, and there's no confirmation before stopping.
- The entry is dated at the moment of stopping (`logged_at = now`), as `timed` entries are. A session that runs across a period boundary counts entirely in the period in which it stops. Pomodoros aren't split between periods.

### Period value

- The sum of `value` over the period's entries, as for `cumulative` and `timed`. `usePeriodValue` and `usePreviousPeriodValue` need no new logic beyond accepting the new type.
- Card: `6 pomodoros` (`1 pomodoro` for one). Previous period: `4 pomodoros last week`.
- Log screen (`MetricLogScreen`): `2 pomodoros · 58 min`. The session length is `logged_at − session_start_at`, and it makes a forgotten-timer entry easy to spot and delete.
- The unit is always the word, pluralised. No emoji.

### Notifications

For pomodoro metrics, a notification fires each time a pomodoro completes, every 25 minutes from the start. It **replaces** the 10-minute "timer is still running" reminder from PR #13, which stays as it is for `timed`. It also covers the forgotten timer.

- One repeating notification with a 25-minute trigger, scheduled on start and cancelled on stop. Title: `{Metric name} · pomodoro complete`. Body: `Keep going, or stop the timer to log it.`
- The text doesn't number the pomodoros, because a repeating trigger can't change its content. Numbered one-off notifications would stop after a cap and take up part of iOS's 64-notification limit.

## Data and schema

- Add `'pomodoro'` to the `metric_type` enum. The migration is `ALTER TYPE metric_type ADD VALUE 'pomodoro';`. It must run on Supabase **before** an app build that can create pomodoro metrics ships.
- Update `specs/001-habit-metric-tracker/contracts/schema.sql` to match.
- `MetricType` in `src/types/index.ts`: add `'pomodoro'`.
- `log_entries` is unchanged. `value` holds the pomodoro count, an integer of 1 or more (ADR 0001).
- No new column on `metrics`. With the length fixed, nothing new needs storing.
- Local mode (`localDb`): add a mock pomodoro metric with a few entries.

## Metrics API

- `type: "pomodoro"`, `value` = the sum of pomodoros (0 if there are none), `unit: "pomodoros"`.
- `granularity=day` buckets pomodoros by day, as it does `timed`.
- Update the type table in `server/README.md` and `prds/008-metrics-api.md`.

## Affected code (rough)

| Area | Change |
|---|---|
| `src/types/index.ts` | Add the type |
| `src/screens/AddMetricScreen` | New option and helper text |
| `src/components/TimerControl` | Branch on `metric.type`: stop handler, running subtitle, fading "no pomodoro" text |
| `src/utils/pomodoro.ts` | `countPomodoros(elapsedMs)` |
| `src/components/MetricCard` | Render the control, value and previous-period label |
| `src/screens/MetricLogScreen` | Entry label |
| `src/services/timerNotifications.ts` | Pomodoro-complete notification instead of the 10-minute reminder |
| `src/services/localDb.ts` | Mock metric |
| `server/src/app.ts` | `unit: "pomodoros"`. `aggregate.ts` already sums every type except `average` and `checklist`, so it needs no change. |
| Supabase | Enum migration |

## Testing

- Unit test for the pomodoro calculation at the edges: 0, 24:59.999, 25:00, 49:59, 50:00, 92:00 and multi-hour sessions.
- Stopping under 25 min inserts no entry. Stopping at 32 min inserts `value: 1` with `session_start_at` set.
- A timer started, app killed and reopened 60 min later, then stopped, logs 2.
- Stopping offline queues the entry, and it syncs later.
- API: a pomodoro metric's period and day values equal the sum of its entries.

## Rollout

1. Run the enum migration on Supabase.
2. Deploy the Metrics API with the unit change. Without it, pomodoro metrics would still be summed correctly, just with `unit: null`.
3. Ship the app build.
