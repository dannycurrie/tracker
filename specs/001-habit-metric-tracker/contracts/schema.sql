-- Habit Metric Tracker — Supabase Schema
-- Branch: 001-habit-metric-tracker | Date: 2026-04-26
-- Reconciled with the live DB: 2026-10-24 (columns, types, defaults, nullability)
--
-- Deploy via Supabase dashboard SQL editor or migration file.
--
-- Access model (013): single-tenant, with no user_id column. RLS lets only the
-- owner's account use the tables, and the anon key has no access. After creating
-- the tables, run scripts/db-lockdown.sql. See prds/009-db-lockdown.md.

-- ============================================================
-- Types
-- ============================================================

CREATE TYPE metric_type AS ENUM ('cumulative', 'timed', 'average', 'checklist', 'pomodoro', 'latest');
-- 010: 'pomodoro' added with: ALTER TYPE metric_type ADD VALUE 'pomodoro';
CREATE TYPE metric_timeframe AS ENUM ('weekly', 'monthly', 'yearly'); -- 014: 'yearly', and 'latest' above. Migration: scripts/migrate-014.sql
CREATE TYPE metric_source AS ENUM ('user', 'apple_health');
CREATE TYPE metric_status AS ENUM ('active', 'inactive'); -- 011

-- ============================================================
-- Tables
-- ============================================================

-- 014: goals, set in the DB only
CREATE TABLE goals (
  id            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name          TEXT         NOT NULL CHECK (char_length(name) > 0),
  year          INTEGER      NOT NULL,
  display_order INTEGER      NOT NULL DEFAULT 0,
  why           TEXT,        -- the user's own reason for the goal
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
  nudges_enabled BOOLEAN     NOT NULL DEFAULT false -- 017: whether its why nudges may be sent
);

CREATE TABLE metrics (
  id              UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT             NOT NULL CHECK (char_length(name) > 0),
  type            metric_type      NOT NULL,
  timeframe       metric_timeframe NOT NULL,
  display_order   INTEGER          NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ      NOT NULL DEFAULT now(),
  source          metric_source    DEFAULT 'user',
  checklist_items JSONB,           -- 007: ordered item labels; null unless type = 'checklist'
  status          metric_status    NOT NULL DEFAULT 'active', -- 011: inactive metrics are hidden in the app; set in the DB only
  nudges_enabled  BOOLEAN          NOT NULL DEFAULT false, -- 012: whether the pulse check may nudge about it; set in the DB only
                                   -- ALTER TABLE metrics ADD COLUMN nudges_enabled BOOLEAN NOT NULL DEFAULT false;
  -- 014: all set in the DB only
  goal_id         UUID             REFERENCES goals(id) ON DELETE SET NULL,
  target          NUMERIC          CHECK (target > 0), -- per period; for yearly metrics, by the end of the year
  quarter_targets NUMERIC[]        CHECK (cardinality(quarter_targets) = 3), -- running totals for the ends of Q1 to Q3
  unit            TEXT             -- e.g. '£' or '%'
);

CREATE TABLE log_entries (
  id               UUID         PRIMARY KEY,
  metric_id        UUID         NOT NULL REFERENCES metrics(id) ON DELETE CASCADE,
  value            NUMERIC      NOT NULL CHECK (value >= 0), -- 014: zero is for 'latest' metrics only; the app enforces it
  logged_at        TIMESTAMPTZ  NOT NULL,
  session_start_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 012: nudges that went out, and the user's answers. The app generates the id
-- and upserts on it, so writes are safe to repeat.
CREATE TABLE nudges (
  id           UUID         PRIMARY KEY,
  metric_id    UUID         REFERENCES metrics(id) ON DELETE SET NULL,
  goal_id      UUID         REFERENCES goals(id) ON DELETE SET NULL,
  rule         TEXT         NOT NULL,
  facts        JSONB        NOT NULL DEFAULT '{}',
  message      TEXT         NOT NULL,
  actions      TEXT[]       NOT NULL DEFAULT '{}',
  send_at      TIMESTAMPTZ  NOT NULL,
  source       TEXT         NOT NULL,
  response     TEXT         CHECK (response IN ('yes', 'not_this_week')), -- null: not answered
  responded_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 017: why nudges that Claude has written. The monthly job adds them, and the
-- app sets sent_at. See prds/017-why-nudges.md.
CREATE TABLE why_messages (
  id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id    UUID         NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  why        TEXT         NOT NULL, -- the goal's reason when this was written
  kind       TEXT         NOT NULL CHECK (kind IN ('any_time', 'recent_progress')),
  metric_id  UUID         REFERENCES metrics(id) ON DELETE CASCADE, -- the metric whose progress it mentions
  message    TEXT         NOT NULL UNIQUE CHECK (char_length(message) > 0), -- may hold one {amount}
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  sent_at    TIMESTAMPTZ, -- null: not used yet
  CONSTRAINT why_messages_progress_has_metric CHECK ((kind = 'recent_progress') = (metric_id IS NOT NULL))
);

-- ============================================================
-- Indexes
-- ============================================================
-- Not verifiable through the REST API; these are the intended indexes.

-- Period range queries: metric + logged_at is the hot path
CREATE INDEX idx_log_entries_metric_logged
  ON log_entries (metric_id, logged_at DESC);

-- Dashboard load
CREATE INDEX idx_metrics_order
  ON metrics (display_order);


-- ============================================================
-- Idempotent insert helper (offline sync)
-- ============================================================
-- Client uses ON CONFLICT DO NOTHING when uploading queued entries.
-- Example:
--   INSERT INTO log_entries (...) VALUES (...) ON CONFLICT (id) DO NOTHING;
