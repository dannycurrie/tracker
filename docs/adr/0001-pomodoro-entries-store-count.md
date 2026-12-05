# Pomodoro log entries store the pomodoro count, not minutes

A pomodoro metric's log entry stores the number of complete pomodoros in the session (`value = 2`), not the session's minutes. `timed` entries store minutes, so this looks inconsistent. We chose it so the period value stays a plain sum, the same as every other summed type, in the app and in the Metrics API. Storing minutes would have needed `floor(value / 25)` per entry everywhere values are read, which is an easy place for bugs. Nothing is lost: the session length is still `logged_at − session_start_at`.

## Consequences

- Changing the 25-minute length later doesn't recalculate history. Old entries keep their counts. A per-metric length would be a new column that applies only from then on.
- Sessions under 25 minutes produce no entry at all, because `log_entries.value` must be greater than 0.
