# Metrics API

A read-only HTTP API over the tracker's Supabase DB. It returns every metric with per-period values that match the app's dashboard. The full design is in [`prds/008-metrics-api.md`](../prds/008-metrics-api.md).

Production: `https://tracker-metrics-api.vercel.app`

## Endpoint

```
GET /v1/metrics?from=<ISO-8601>&to=<ISO-8601>[&granularity=period|day]
Authorization: Bearer <API_KEY>
```

`from` and `to` must be date-times with an offset or `Z`, with `from < to`. The window is half-open, `[from, to)`, and can span at most 2 years. A future `to` is fine.

```sh
curl -H "Authorization: Bearer $API_KEY" \
  "https://tracker-metrics-api.vercel.app/v1/metrics?from=2026-10-01T00:00:00Z&to=2026-10-24T00:00:00Z"
```

In a query string, write a `+` offset as `%2B`. An unencoded `+` decodes to a space, but the server accepts that too.

### Response

Every metric created before `to`, in `display_order`. Each metric has a `periods[]` array: every period of the metric's own timeframe that overlaps the window, oldest first.

- **Weekly** periods run Monday 00:00 to Monday 00:00, **monthly** periods run from the 1st to the 1st and **yearly** periods run from 1 January to 1 January, all in `USER_TZ`. `start` and `end` are given in that timezone with its offset.
- A period that the window cuts off is still computed over the **whole** period, so it matches the app, and it's flagged `partial: true`.
- Periods that ended before the metric was created are left out.
- `entryCount` is the number of log entries in the period.

| Type | `value` | Extra fields |
|---|---|---|
| `cumulative` | Sum of entries (0 if there are none) | |
| `timed` | Sum in minutes (0 if there are none); `unit: "minutes"` | |
| `average` | Mean to 1 decimal place, or `null` if there are no entries | |
| `checklist` | Number of checked items | `total`, `items: [{ label, checked }]` |
| `pomodoro` | Sum of complete pomodoros (0 if there are none); `unit: "pomodoros"` | |
| `latest` | The most recent entry before the period ends, however old, or `null` if nothing had been logged by then. Can be 0. | |

A `latest` value carries forward into periods with no entries, so a period can have a value with an `entryCount` of 0.

Each metric also has these fields, which are `null` when not set:

| Field | Meaning |
|---|---|
| `unit` | The metric's own unit, such as `£` or `%`. Without one, it's the default for the type shown above. |
| `goal` | `{ id, name, year, displayOrder }`: the goal the metric belongs to |
| `target` | The target for one period of the metric's own timeframe, at either granularity. For a yearly metric, it's the target for the end of the year. |
| `quarterTargets` | Three running totals, for the ends of March, June and September. `target` is the fourth. |

```json
{
  "id": "…",
  "name": "Moon fund",
  "type": "cumulative",
  "timeframe": "yearly",
  "source": "user",
  "unit": "£",
  "goal": { "id": "…", "name": "Build a moon base", "year": 2026, "displayOrder": 1 },
  "target": 1000,
  "quarterTargets": [100, 300, 600],
  "periods": [
    { "start": "2026-01-01T00:00:00+00:00", "end": "2027-01-01T00:00:00+00:00", "partial": true, "entryCount": 7, "value": 420 }
  ]
}
```

### Granularity

`granularity` is optional and is echoed in the response's top-level `granularity` field.

- `period` (the default): each metric is bucketed by its own timeframe, as above.
- `day`: `cumulative`, `timed`, `average`, `pomodoro` and `latest` metrics get one bucket per calendar day in `USER_TZ`, from local midnight to the next local midnight. The clocks-forward Sunday is 23 hours and the clocks-back Sunday is 25. Buckets have the same shape and rules as periods.
- **Checklists ignore it** and always use their own timeframe, because ticks are keyed to the period start.

Over a whole week, day buckets add up to the weekly bucket for sums. For averages, weight each day's mean by its `entryCount`. For `latest`, the last day's value is the week's.

### Errors

The body is always `{ "error": { "code", "message" } }`.

| Status | Codes |
|---|---|
| 400 | `missing_parameter`, `invalid_timestamp`, `invalid_range`, `range_too_large`, `invalid_granularity` |
| 401 | `unauthorized` |
| 404 | `not_found` |
| 500 | `internal_error`, `server_misconfigured` |

## Known limitations

1. **Offline-queued entries aren't visible.** Entries waiting in a device's offline queue only show up once that device syncs.
2. **Checklist items are matched by index.** If a checklist's items are reordered or edited, past periods report the current labels against the old ticks.
3. **Ticks made in another timezone can show as unchecked.** The app keys each tick to the period start *as the device computed it*. A tick made while the device was in another timezone uses that zone's midnight and won't match the period computed in `USER_TZ`. Example: one tick on 5 Aug 2026 was made on Paris time, so the week of 3 Aug reports it unchecked.

## Configuration

Copy `.env.example` to `.env` for local work. In Vercel, these are set for **Production only**, so preview deployments return `server_misconfigured`.

| Var | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SECRET_KEY` | Secret key. It bypasses RLS, so the server reads every row. |
| `API_KEY` | Bearer token for callers, at least 32 characters (`openssl rand -base64 32`) |
| `USER_TZ` | IANA timezone periods are computed in, e.g. `Europe/London` |
| `ANTHROPIC_API_KEY` | For the monthly why messages job only. The Metrics API works without it. |

To rotate `API_KEY`, change it in Vercel and redeploy.

## Why messages job

`api/why-messages.ts` runs at 06:00 on the 1st of each month. It asks Claude for short messages about why each goal matters and stores them in `why_messages` for the app to send. See `prds/017-why-nudges.md`.

It's a private function that only Vercel's scheduler can call, so it has no URL. To run it now, from `server/`:

```sh
npx vercel schedules invoke why-messages
```

It's safe to run again: it only tops up goals that are short of messages. The log shows how many were added, removed and rejected, but never their text. It fails if Claude declines or the key is missing, and messages already stored are kept.

## Development

```sh
npm install
npm run dev        # http://localhost:3000, reads .env
npm test           # Vitest: periods (incl. parity with the app), aggregation, routes
npm run typecheck
```

The server imports `periodValue`, `checklist` and the shared types from the app's `src/`, so the two stay in step. `src/periods.ts` reimplements the app's period logic in a timezone-aware way, and a test checks the two give the same results.

## Deployment

Vercel project `tracker-metrics-api`: Root Directory `server`, "Include files outside the Root Directory" on (needed for the `src/` imports), Node 24. Every push to `main` deploys to production. `vercel.json` routes every path to `api/index.ts`, and Express handles routing from there.
