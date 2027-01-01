# 01: Shared period value and root test runner

**What to build:** Groundwork that changes nothing for the user. The app gains a root `npm test` that runs Vitest, so that `CLAUDE.md`'s `npm test && npm run lint` works. The sum-or-average logic that the current-period and previous-period value hooks each copy today moves into one pure helper. Both hooks use it, and the pulse check rules will reuse it. Spec: `prds/012-pulse-check.md`.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `npm test` at the repo root runs Vitest over the app's pure modules and passes
- [x] One pure helper gives a metric's period value from its type and entries: an average for average metrics, otherwise a sum
- [x] Both period-value hooks use the helper, and the values shown in the app are unchanged
- [x] The helper has tests covering summed types, average, and no entries
- [x] The server's `npm test` still passes
