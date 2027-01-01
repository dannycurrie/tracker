# 02: Metrics screen grouped by goal, with typed amounts

**What to build:** The metrics screen groups cards by goal. Yearly counts and latest-number metrics take a typed amount and show their unit. "Add metric" moves to Settings and offers the new options. Spec: `prds/014-goals-and-metrics.md`.

**Blocked by:** 01

**Status:** done

- [x] Sections in goal order, "Other" last, no headings when there are no goals
- [x] Typed amounts work for yearly counts and `latest` metrics; zero only for `latest`
- [x] Units and thousands are formatted on cards and log screens; existing metrics look the same
- [x] The add button is gone from the header, Settings has "Add metric", and the empty state says where it is
- [x] Yearly and Latest number can be chosen when adding a metric
- [x] Vitest tests cover grouping, amount parsing and formatting
