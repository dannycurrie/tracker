# PRD: Why nudges

**Status**: Built, not yet run against Claude
**Terms**: see `GLOSSARY.md`: *goal*, *nudge*, *why nudge*, *metric*
**Brief**: `prds/Tracker pulse check and 2027 plan view.md`, phase 5
**Date**: 2027-01-01
**Branch**: `017-why-nudges`

## Problem

Metric nudges ask for action. Nothing reminds the user why a goal was worth setting.

## Solution

Every Monday at 08:00 the app sends a short message, written by Claude, that connects one goal to the reason the user gave for it. A monthly job writes the messages ahead of time and the app schedules them on the device.

## Decisions

### Messages

- Claude is sent each goal's name and `why`, the names of its metrics that can show progress, and the messages already written for it. It's never sent targets, amounts or entries.
- Claude may rephrase or develop the user's reason, but not add a new one. Each message is stored with the `why` it was written from.
- A message is either **any time**, which claims no effort, or **recent progress**, which is about one metric and last week. Progress messages can hold one `{amount}` placeholder, which the app fills in.
- Only weekly counts, minutes and pomodoros can show progress, and never metrics in £ or %.
- The job throws away a message that:
  - has an exclamation mark, more than two sentences or more than 200 characters
  - has a digit, or a number word that isn't in the user's reason
  - is for any time but mentions this week, last week or recent effort
  - is about progress but doesn't say "last week", or names a metric it wasn't given
  - repeats an earlier message

### The job

- It runs on the 1st of each month at 06:00 in the user's timezone, as a private Vercel function with no public URL. It can also be run by hand.
- It tops up each of this year's goals to four unused messages: two of each kind, or four for any time if no metric can show progress. If nothing is needed, Claude isn't called.
- Unused messages are replaced when the goal's `why` changes, or when their metric can no longer show progress. The app stops using them straight away.
- Goals with no `why` are skipped, and their unused messages removed.
- It uses Claude Opus 5.5. If a safety filter declines the request, it's retried on another Claude model.
- If the job fails, messages already stored are still sent. The log has counts and reasons for rejection, never the text.

### Sending

- A goal's messages are sent only if `goals.nudges_enabled` is on. It's off by default, so that the first batch can be read first. Later batches need no approval, and the user can delete a message at any time.
- The goal that has waited longest goes next, then display order. A goal with nothing suitable is passed over.
- A recent progress message is preferred if its metric has entries last week. Otherwise one for any time is used.
- No message is used twice. The device remembers what it has sent, and sets `sent_at` when it's next online.
- A why nudge counts as Monday's nudge, so nothing goes out at 17:30. With no message to send, the usual rules apply on Monday.
- It has no buttons. Tapping it opens the plan view, scrolled to the goal, which is outlined for a few seconds.
- It's recorded in `nudges` with rule `why` and source `claude`.
- If goals or messages can't be loaded, the copies on the device are used, and metric nudges carry on.

### Rollout

Before merging: `scripts/migrate-017.sql`, then `scripts/db-lockdown.sql` again. `ANTHROPIC_API_KEY` goes in Vercel, for Production only.

## Out of scope

Approving messages in the app, Claude choosing metric nudges, and remote push.
