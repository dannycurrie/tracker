# 04: Stalled rule

**What to build:** The user is nudged when a metric has stalled: each of the last two complete weeks is under half the average of the four weeks before them. It stays quiet once this week's total reaches half the usual level. Stalled takes priority over Nothing yet. Average and checklist metrics never get it. Spec: `prds/012-pulse-check.md`.

**Blocked by:** 02: First nudge: Nothing yet

**Status:** done

- [x] Stalled fires only when both of the last two complete weeks are under half the usual level (the average of the four complete weeks before them)
- [x] It stays quiet once this week's total reaches half the usual level.
- [x] It needs six complete weeks since the metric was created and a usual level above 0. Otherwise Stalled doesn't fire, and Nothing yet still can
- [x] It applies only to summed types (cumulative, timed, pomodoro)
- [x] Priority: Stalled beats Nothing yet, both within one metric and across metrics
- [x] At least four wordings, never repeating the previous one
- [x] The proposal's facts include the last two weeks and the usual level
- [x] Vitest tests cover firing and not firing, both guards, the type limits, priority, and complete-week boundaries
