# 07: Nudge history

**What to build:** Every nudge that goes out, and the user's answer, is kept in a new `nudges` table, so later Claude-chosen nudges can learn from what gets answered. The device writes a row once a nudge's send time has passed (on the next foreground) or when the user answers. Writes work offline and are safe to repeat. Ignored nudges keep `response = null`. Spec: `prds/012-pulse-check.md`.

**Blocked by:** 06: Answer buttons and follow-ups

**Status:** built, device check outstanding

- [x] Migration SQL creates `nudges` with these columns, and `schema.sql` is updated:
  - `id` (uuid generated on the device, primary key)
  - `metric_id` (nullable, foreign key to `metrics`)
  - `goal_id` (nullable, no foreign key yet)
  - `rule`, `facts` (jsonb), `message`, `actions` (text[]), `send_at`, `source`
  - `response` (nullable: `yes` or `not_this_week`), `responded_at`, `created_at`
- [x] Nudges whose send time has passed are written on the next foreground, and answers update their row
- [x] Writes are upserts on the device-generated id. Offline writes are queued and uploaded later, with no duplicates
- [x] In local mode the rows go to `localDb`
- [x] Nudges that were planned but replaced are never written
- [ ] Checked by hand: an answer given offline reaches `nudges` once back online
