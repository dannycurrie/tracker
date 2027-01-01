-- 017: why nudges.
-- Run in the Supabase SQL editor, then run scripts/db-lockdown.sql again.
-- Run both before merging the PR. Safe to run again.

-- Off by default, so that the first messages can be read before any are sent.
ALTER TABLE goals ADD COLUMN IF NOT EXISTS nudges_enabled BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS why_messages (
  id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id    UUID         NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  why        TEXT         NOT NULL,
  kind       TEXT         NOT NULL CHECK (kind IN ('any_time', 'recent_progress')),
  metric_id  UUID         REFERENCES metrics(id) ON DELETE CASCADE,
  message    TEXT         NOT NULL UNIQUE CHECK (char_length(message) > 0),
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  sent_at    TIMESTAMPTZ,
  CONSTRAINT why_messages_progress_has_metric CHECK ((kind = 'recent_progress') = (metric_id IS NOT NULL))
);
-- Closed to everyone until db-lockdown.sql adds the owner's policy.
ALTER TABLE why_messages ENABLE ROW LEVEL SECURITY;
-- Supabase normally grants these itself. The monthly job fails without the first.
GRANT SELECT, INSERT, DELETE ON why_messages TO service_role;
GRANT ALL ON why_messages TO authenticated;
