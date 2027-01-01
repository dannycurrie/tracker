# 06: Answer buttons and follow-ups

**What to build:** Nothing yet nudges carry **Yes, tonight** and **Not this week**. Stalled nudges carry **Yes, tomorrow** and **Not this week**.
- **Yes** schedules a single follow-up at 21:00: the same day for Yes, tonight, the next day for Yes, tomorrow. It isn't scheduled if Yes, tonight comes after 21:00.
- **Not this week** silences every rule for that metric until Monday 00:00.
- Logging against the metric cancels its pending follow-up.
- Follow-ups don't count towards the daily limit. They have about four rotating wordings and no buttons.
- Both buttons, and tapping a nudge or follow-up, open the screen where that metric is logged: its checklist, or the dashboard for other types. This works whether the app is closed, in the background or open.

Spec: `prds/012-pulse-check.md`.

**Blocked by:** 02: First nudge: Nothing yet; 04: Stalled rule

**Status:** built, device check outstanding

- [x] Two notification categories are registered, and both actions bring the app to the foreground
- [x] A pure `applyAnswer(state, answer, now)` returns the new state and the follow-up, if any, including the cut-off after 21:00
- [x] Not this week silences every rule for that metric until the next Monday 00:00 local, and the planner respects it
- [x] Logging against the metric cancels its pending follow-up
- [x] The follow-up time (21:00) is one constant. Follow-ups don't count towards the daily limit
- [ ] Answers are handled on cold start from a killed app, from the background and in the foreground
- [x] Milestone and Ahead nudges have no buttons
- [x] Vitest tests cover each answer, the cut-off after 21:00, silence expiry at Monday 00:00, and logging cancelling the follow-up
- [ ] Checked by hand on a device in all three app states. Timer reminders still fire
