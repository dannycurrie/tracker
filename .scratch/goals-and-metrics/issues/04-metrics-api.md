# 04: Metrics API

**What to build:** The API supports yearly and `latest` metrics, and returns each metric's goal, target and unit. Spec: `prds/014-goals-and-metrics.md`.

**Blocked by:** 01

**Status:** done

- [x] App and API return the same value for every type and timeframe
- [x] `latest` carries forward from before the requested window, for both granularities
- [x] Goal, target and quarter-end targets are returned; existing fields are unchanged; `why` isn't returned
- [x] The README documents the new fields
