# 05: Ahead rule

**What to build:** When this week's total has already passed last week's, and last week's wasn't zero, the user gets a nudge without buttons that notices the progress. It goes out at most once per metric per week. Ahead depends on new logging, so it's never planned for future days. A log after 17:30 makes it go out at the next 17:30, unless the week ends first. Spec: `prds/012-pulse-check.md`.

**Blocked by:** 02: First nudge: Nothing yet

**Status:** done

- [x] Ahead fires when this week's total is above last week's and last week's is above 0, for summed types only
- [x] It ranks below Stalled and Nothing yet
- [x] At most once per metric per week. Once one has gone out, it isn't planned again for that metric that week
- [x] It's never planned for days after today. A log after today's 17:30 plans it for tomorrow at 17:30, and it's dropped if the week has rolled over
- [x] No buttons
- [x] At least four wordings, never repeating the previous one
- [x] Vitest tests cover the threshold, last week being zero, once per week, priority, and the next-day and week-rollover cases
