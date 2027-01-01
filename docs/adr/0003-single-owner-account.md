# One owner account guards the database, with no user_id column

The app signs in to a single account created by hand in Supabase, and row-level security lets only that account's id use the tables. We didn't add a `user_id` column: with one user it would hold the same value in every row, and need a backfill. Anonymous sign-in was rejected because each reinstall makes a new user, cut off from the existing data. Magic links and Sign in with Apple were rejected as setup that only pays off with more users.

## Consequences

- The password is typed into the app once per device. It must never be in the code, the bundle or an `EXPO_PUBLIC_` variable.
- The anon key also loses its table permissions. With RLS alone, a signed-out read returns no rows and no error, which the app would cache as "no metrics".
- Every new table needs its own RLS policy. It's closed to the anon key by default, but not to other signed-in accounts.
- A second user would need a `user_id` column, a backfill and new policies.
