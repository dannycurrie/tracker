export type MetricType = 'cumulative' | 'timed' | 'average' | 'checklist' | 'pomodoro' | 'latest';
export type MetricTimeframe = 'weekly' | 'monthly' | 'yearly';
export type MetricSource = 'user' | 'apple_health';
export type MetricStatus = 'active' | 'inactive';

export interface Metric {
  id: string;
  name: string;
  type: MetricType;
  timeframe: MetricTimeframe;
  source: MetricSource;
  display_order: number;
  created_at: string;
  checklist_items: string[] | null;
  status: MetricStatus;
  nudges_enabled?: boolean; // set in the DB only; missing on rows cached before the column existed
  // Set in the DB only. Missing on rows cached before the columns existed.
  goal_id?: string | null;
  target?: number | null;
  quarter_targets?: number[] | null; // running totals for the ends of Q1 to Q3
  unit?: string | null;
}

export interface Goal {
  id: string;
  name: string;
  year: number;
  display_order: number;
  why: string | null;
  nudges_enabled?: boolean; // whether its why nudges may be sent; missing on rows cached before the column existed
}

export type WhyMessageKind = 'any_time' | 'recent_progress';

/** A why nudge that Claude has written ahead of time. */
export interface WhyMessage {
  id: string;
  goal_id: string;
  why: string; // the goal's reason when this was written
  kind: WhyMessageKind;
  metric_id: string | null; // the metric whose progress it mentions; null for any time
  message: string; // a recent progress one may hold one {amount}
  created_at: string;
  sent_at: string | null;
}

export interface LogEntry {
  id: string;
  metric_id: string;
  value: number;
  logged_at: string;
  session_start_at: string | null;
  created_at: string;
}

/** What a period value is computed from. */
export type EntryValue = Pick<LogEntry, 'value' | 'logged_at'>;

export interface PendingLogEntry {
  id: string;
  metric_id: string;
  value: number;
  logged_at: string;
  session_start_at: string | null;
}
