# PRD: Plan view

**Status**: Built
**Terms**: see `GLOSSARY.md`: *goal*, *target*, *pace*, *metric*, *period*
**Brief**: `prds/Tracker pulse check and 2027 plan view.md`, phase 4
**Date**: 2027-01-01
**Branch**: `016-plan-view`

## Problem

Goals and targets are in the database, but the app doesn't show them. There's no quick way to see how the year is going.

## Solution

A read-only home screen with one card per goal and a progress bar for each of its metrics. The metrics screen is one tap away.

## Decisions

### Goals

- The plan view shows this year's goals in display order, each with its metrics in their own display order. A goal without metrics says so. Metrics without a goal appear only on the metrics screen.
- Tapping a goal opens the metrics screen with only that goal's metrics, still grouped by period, and every group open. "Show all" removes the filter. This replaces the brief's "opens at that section", because the metrics screen no longer has goal sections.
- Nothing can be logged or edited from the plan view.

### Progress

- A metric with a target has a bar: its value as a share of the target, in its own timeframe. The bar stops at full; the figures don't.
- A metric without a target shows its value and no bar. So do checklists, which show items done.
- **Yearly totals** have a marker at today's pace. Pace is the running total due by the start of today: even through the year, or even between quarter-end targets where they're set.
- A yearly total below pace says so with the amount due by now, in the same grey as other small text. The amount is rounded down to a whole number, so a target of four a year isn't behind until the first is due.
- **Yearly `latest` metrics** have a marker at the next quarter-end target, if set, and say what it is while they're below it. In the last quarter the target is next, so there's no marker. Without quarter-end targets there's no marker.
- Weekly and monthly metrics have no marker.
- Quarter-end targets are ignored unless there are exactly three.

### Navigation

- The plan view is the first screen. The metrics screen gains a back button.
- Nudges, and adding a metric, open the metrics screen with no filter.

### Data

- Values come from the same queries and offline copies as the metrics screen. A value that can't be loaded shows "—" and never counts as behind pace.
- Both screens refresh when the app returns to the foreground, so neither shows yesterday's pace or last week's value.

There are no database or API changes.

## Out of scope

Editing goals, other years' goals, pace for weekly and monthly metrics, and why nudges (phase 5).
