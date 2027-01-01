-- 014: goals, targets, yearly metrics and latest-number metrics.
-- Run in the Supabase SQL editor, then run scripts/db-lockdown.sql again.
-- Run both before merging the PR. Safe to run again.

ALTER TYPE metric_timeframe ADD VALUE IF NOT EXISTS 'yearly';
ALTER TYPE metric_type ADD VALUE IF NOT EXISTS 'latest';

CREATE TABLE IF NOT EXISTS goals (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT         NOT NULL CHECK (char_length(name) > 0),
  year          INTEGER      NOT NULL,
  display_order INTEGER      NOT NULL DEFAULT 0,
  why           TEXT,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- Closed to everyone until db-lockdown.sql adds the owner's policy.
ALTER TABLE goals ENABLE ROW LEVEL SECURITY;
-- Supabase normally grants these itself. The Metrics API fails without the first.
GRANT SELECT ON goals TO service_role;
GRANT ALL ON goals TO authenticated;

ALTER TABLE metrics
  ADD COLUMN IF NOT EXISTS goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target NUMERIC CHECK (target > 0),
  ADD COLUMN IF NOT EXISTS quarter_targets NUMERIC[] CHECK (cardinality(quarter_targets) = 3),
  ADD COLUMN IF NOT EXISTS unit TEXT;

-- Zero is allowed for latest-number metrics. The app rejects it for the rest.
ALTER TABLE log_entries DROP CONSTRAINT IF EXISTS log_entries_value_check;
ALTER TABLE log_entries ADD CONSTRAINT log_entries_value_check CHECK (value >= 0);

ALTER TABLE nudges DROP CONSTRAINT IF EXISTS nudges_goal_id_fkey;
ALTER TABLE nudges ADD CONSTRAINT nudges_goal_id_fkey
  FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL;

-- Should be one row: CHECK ((value >= (0)::numeric)). If there's another, it has an
-- unexpected name and still blocks zero, so drop it.
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'log_entries'::regclass AND contype = 'c';
