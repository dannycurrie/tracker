# PRD: Database lockdown

**Status**: Built, and switched on in production by following the rollout below.
**Decisions**: `docs/adr/0003-single-owner-account.md`
**Date**: 2026-10-24, design added 2027-01-01
**Branch**: `013-db-lockdown`
**Found during**: `plans/008-metrics-api/01-verify-live-db.md`

## Problem

Before this change, nothing restricted access to the production Supabase DB. Row-level security (RLS) was off, the app never signed in, and the anon key ships in the app bundle. Anyone who extracted that key could read, change or delete all tracker data.

## Goal

Only the owner's devices, and the Metrics API, can read or write the data.

## Design

- **One account**, created by hand in Supabase. The user signs in once per device with its email and password. There's no sign-up in the app.
- **RLS policies** on `metrics`, `log_entries` and `nudges` allow only that account's id. No `user_id` column and no backfill.
- **The anon key loses all table permissions**, so signed-out requests fail instead of returning nothing.
- **The Metrics API is unchanged.** Its secret key bypasses RLS.

### In the app

- Whether the user is signed in is read from the keychain, never the network. Launching offline with an expired session goes straight to the app.
- Being offline never signs the user out. Only the server rejecting the session does, such as after a password change. The sign-in screen then shows, and anything queued is kept.
- After signing in or refreshing a session, the app uploads the offline queue and reloads.
- Queued entries stay queued until they've been uploaded. Before, closing the app during an upload could lose them.
- Local mode has no sign-in.

## Rollout

The order matters: once step 4 runs, a phone that isn't signed in can't load or save.

1. In Supabase, under Authentication, add a user with an email and a strong password, and auto-confirm it. It must be the only user.
2. In the Authentication settings, turn off new sign-ups, and check that anonymous sign-ins are off.
3. Install this build and sign in. Check that metrics load and that logging works.
4. Run `scripts/db-lockdown.sql` in the SQL editor. It stops if there isn't exactly one account. Each row of the result should say `rls_on` is true and `anon_can_read` is false.
5. Run `scripts/check-db-lockdown.sh`. It should end with "Locked down."
6. Check by hand:
   - [x] the app still loads and logs
   - [x] an entry logged in airplane mode uploads once back online
   - [x] the Metrics API still returns data
   - [x] the data is still there after deleting and reinstalling the app

To undo step 4, run the commands at the bottom of `scripts/db-lockdown.sql`.

## Settled questions

- **Rotate the anon key?** No need. After step 4 it gives no access to the data.
- **Backfill existing rows?** Not needed without a `user_id` column.

## Out of scope

A sign-out button, password reset in the app, and more than one user.
