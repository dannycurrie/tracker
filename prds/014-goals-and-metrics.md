# PRD: Goals and metrics

**Status**: Built
**Terms**: see `GLOSSARY.md`: *goal*, *target*, *milestone*, *period*, *metric*
**Brief**: `prds/Tracker pulse check and 2027 plan view.md`, phase 3
**Date**: 2027-01-01
**Branch**: `014-goals-and-metrics`

## Problem

Tracker knows what the user does each week, but not what it's for. Metrics aren't tied to the year's goals, nothing has a target, and yearly amounts such as savings can't be tracked at all.

## Solution

Metrics can belong to a goal, have a target, and run over a year. The metrics screen groups them by period. Yearly totals and latest-number metrics take a typed amount. The pulse check marks every 10% of a yearly target.

Real goal names, targets and amounts live only in the database. This repo is public.

## Decisions

### Goals

- A goal has a name, a year, a display order and the user's own reason for it (`why`).
- A metric belongs to one goal at most. Goals are only edited in the database.
- The metrics screen doesn't show goals; the plan view will.

### Metrics

- **Yearly timeframe**: 1 January to 1 January in the user's timezone.
- **`latest` type**: the value is the most recent entry before the period ends, however old, so it carries forward into periods with no entry. Without any entry there's no value. Higher is assumed to be better.
- The log screen of a `latest` metric lists all its entries, because the value may come from an earlier period.
- **Zero** can be logged for `latest` metrics only. The database accepts zero for any metric, because a constraint can't see the metric's type; the app enforces the rest.
- **Target**: in the metric's own timeframe; for a yearly metric, by the end of the year.
- **Quarter-end targets**: three running totals, for the ends of March, June and September. The target is the fourth.
- **Unit**: optional text. `£` goes before the number and `%` straight after it. Anything else follows a space.
- Goal, target, quarter-end targets and unit are set in the database only.

### Metrics screen

- Metrics are grouped under "This week", "This month" and "This year", in that order, by timeframe. Each group is in display order, and groups without metrics aren't shown. This replaced grouping by goal on 2027-01-01.
- Tapping a heading closes or opens its group. All start open, any number can be open, and the device remembers which are closed. A closed heading says if a timer is running inside.
- Adding a metric opens its group.
- The add button moves to Settings as "Add metric", which also offers Yearly and Latest number.
- Yearly counts and `latest` metrics take a typed amount. Weekly and monthly counts keep "+ Add".
- Existing metrics look the same as before.

### Milestones

- A yearly total with a target and nudges switched on has a milestone at each 10% of the target, up to 100%.
- Only the highest mark passed is sent, and no mark is sent twice in a year, even if entries are deleted and logged again.
- A milestone that loses the day to a higher-priority nudge waits for the next free day.
- Messages give the percentage and never the amount, because they show on the lock screen.
- Stalled, Nothing yet and Ahead stay weekly only.

### Metrics API

- Supports yearly and `latest`, and returns the same values as the app.
- Each metric gains `goal` (`id`, `name`, `year`, `displayOrder`, or null), `target` and `quarterTargets`. `unit` returns the stored unit if there is one. Existing fields don't change. `why` isn't returned.

### Database

`scripts/migrate-014.sql`, then `scripts/db-lockdown.sql` again, which now covers `goals`. Both must run **before** the PR is merged, because merging deploys the API, which reads the new table.

## Out of scope

The plan view and pace (phase 4), why nudges (phase 5), editing goals in the app, milestones for `latest` metrics, and metrics where lower is better.
