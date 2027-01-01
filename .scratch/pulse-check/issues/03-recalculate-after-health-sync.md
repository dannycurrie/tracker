# 03: Recalculate after health sync

**What to build:** Entries synced from Apple Health count before the nudges are recalculated. When the app comes to the foreground, the pulse check waits for health sync to finish before recalculating, so a nudge isn't left in place for a metric that the sync just filled. Spec: `prds/012-pulse-check.md`.

**Blocked by:** 02: First nudge: Nothing yet

**Status:** done

- [x] The health sync hook exposes an `onSynced` callback that fires when sync finishes
- [x] It also fires if sync fails or Health isn't available, so recalculation still happens
- [x] Recalculating on foreground runs after `onSynced`, and triggers that arrive close together are debounced into one run
- [x] Existing health sync behaviour is unchanged
