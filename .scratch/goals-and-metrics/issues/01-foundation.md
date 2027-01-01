# 01: Yearly and latest foundation

**What to build:** The schema, types, yearly periods, and the `latest` value rule shared by the app and the API. Goals load with an offline copy and in local mode. Spec: `prds/014-goals-and-metrics.md`.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Migration adds goals, the metric columns, yearly, `latest`, zero values and the `nudges.goal_id` foreign key, and leaves existing rows unchanged
- [x] The lockdown script and its check cover `goals`
- [x] App and server yearly periods match, including across clock changes
- [x] A `latest` value is the most recent entry before the period ends, online, offline and in local mode
- [x] Goals load online, offline and in local mode. If they can't load, metrics still show
