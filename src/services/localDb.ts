import { createKV } from '../utils/storage';
import { EntryValue, Goal, Metric, LogEntry, MetricType, MetricTimeframe, MetricSource, PendingLogEntry, WhyMessage } from '../types';
import { NudgeRow } from '../pulseCheck/history';
import { getPeriodWindow } from '../utils/periods';
import { stableChecklistItemId } from '../utils/checklist';

const storage = createKV('local-db');

const METRICS_KEY = 'local:metrics';
const ENTRIES_KEY = 'local:log_entries';
const NUDGES_KEY = 'local:nudges';
const WHY_SENT_KEY = 'local:why_sent';
const SEEDED_KEY = 'local:seeded';

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 86_400_000).toISOString();
}

// Goals are only set in the DB, so these are fixed.
const MOCK_GOALS: Goal[] = ['finances', 'thinking', 'career', 'family', 'communication', 'creative'].map(
  (name, i) => ({
    id: `mock-goal-${i + 1}`,
    name: `Mock ${name}`,
    year: new Date().getFullYear(),
    display_order: i,
    why: i < 2 ? 'A mock reason.' : null,
    nudges_enabled: i < 2,
  })
);

function mockWhyMessage(id: string, goalId: string, message: string, metricId: string | null = null): WhyMessage {
  const kind = metricId ? 'recent_progress' : 'any_time';
  return { id, goal_id: goalId, why: 'A mock reason.', kind, metric_id: metricId, message, created_at: '2027-01-01T06:00:00Z', sent_at: null };
}

const MOCK_WHY_MESSAGES: WhyMessage[] = [
  mockWhyMessage('mock-why-1', 'mock-goal-1', 'A mock message about why finances matter.'),
  mockWhyMessage('mock-why-2', 'mock-goal-2', 'A mock message about why thinking matters.'),
  mockWhyMessage('mock-why-3', 'mock-goal-2', 'Reading last week: {amount}. A mock reason it matters.', 'mock-2'),
];

function buildSeedMetrics(): Metric[] {
  return [
    { id: 'mock-1', name: 'Cups of coffee', type: 'cumulative', timeframe: 'weekly',  source: 'user', display_order: 0, created_at: hoursAgo(72), checklist_items: null, status: 'active' },
    { id: 'mock-2', name: 'Reading',         type: 'timed',       timeframe: 'weekly',  source: 'user', display_order: 1, created_at: hoursAgo(72), checklist_items: null, status: 'active', goal_id: 'mock-goal-2', target: 120 },
    { id: 'mock-3', name: 'Sleep quality',   type: 'average',     timeframe: 'monthly', source: 'user', display_order: 2, created_at: hoursAgo(72), checklist_items: null, status: 'active' },
    { id: 'mock-4', name: 'Morning Routine', type: 'checklist',   timeframe: 'weekly',  source: 'user', display_order: 3, created_at: hoursAgo(72), checklist_items: ['Workout', 'Vitamins', 'Cold shower', 'Meditation'], status: 'active', goal_id: 'mock-goal-4' },
    { id: 'mock-5', name: 'Deep work',       type: 'pomodoro',    timeframe: 'weekly',  source: 'user', display_order: 4, created_at: hoursAgo(72), checklist_items: null, status: 'active', goal_id: 'mock-goal-2' },
    { id: 'mock-6', name: 'Old habit',       type: 'cumulative',  timeframe: 'weekly',  source: 'user', display_order: 5, created_at: hoursAgo(72), checklist_items: null, status: 'inactive' }, // hidden
    { id: 'mock-7', name: 'Feedback given',  type: 'cumulative',  timeframe: 'weekly',  source: 'user', display_order: 6, created_at: daysAgo(70), checklist_items: null, status: 'active', nudges_enabled: true, goal_id: 'mock-goal-5', target: 3 }, // slipped: nudges
    { id: 'mock-8', name: 'Mock savings',    type: 'cumulative',  timeframe: 'yearly',  source: 'user', display_order: 7, created_at: daysAgo(400), checklist_items: null, status: 'active', nudges_enabled: true, goal_id: 'mock-goal-1', target: 1000, unit: '£' }, // 35%: milestone
    { id: 'mock-9', name: 'Mock retention',  type: 'latest',      timeframe: 'yearly',  source: 'user', display_order: 8, created_at: daysAgo(400), checklist_items: null, status: 'active', goal_id: 'mock-goal-3', target: 90, quarter_targets: [75, 80, 85], unit: '%' },
    { id: 'mock-10', name: 'Mock songs',    type: 'cumulative',  timeframe: 'yearly',  source: 'user', display_order: 9, created_at: daysAgo(400), checklist_items: null, status: 'active', goal_id: 'mock-goal-6', target: 12 },
  ];
}

function buildSeedEntries(): LogEntry[] {
  const now = hoursAgo(0);
  const checklistPeriodStart = getPeriodWindow('weekly').start;
  return [
    // Cups of coffee — 3 taps within the last 6 hours (always in current period)
    { id: 'mock-log-1', metric_id: 'mock-1', value: 1, logged_at: hoursAgo(6),   session_start_at: null, created_at: now },
    { id: 'mock-log-2', metric_id: 'mock-1', value: 1, logged_at: hoursAgo(3),   session_start_at: null, created_at: now },
    { id: 'mock-log-3', metric_id: 'mock-1', value: 1, logged_at: hoursAgo(0.5), session_start_at: null, created_at: now },
    // Reading — two sessions (15 min + 10 min = 25 min)
    { id: 'mock-log-4', metric_id: 'mock-2', value: 15, logged_at: hoursAgo(5), session_start_at: hoursAgo(5.25), created_at: now },
    { id: 'mock-log-5', metric_id: 'mock-2', value: 10, logged_at: hoursAgo(2), session_start_at: hoursAgo(2.17), created_at: now },
    // Deep work — two sessions: 58 min (2 pomodoros) + 32 min (1 pomodoro) = 3 pomodoros
    { id: 'mock-log-9',  metric_id: 'mock-5', value: 2, logged_at: hoursAgo(4), session_start_at: new Date(Date.now() - 4 * 3_600_000 - 58 * 60_000).toISOString(), created_at: now },
    { id: 'mock-log-10', metric_id: 'mock-5', value: 1, logged_at: hoursAgo(1), session_start_at: new Date(Date.now() - 3_600_000 - 32 * 60_000).toISOString(), created_at: now },
    // Sleep quality — ratings 3, 4, 5 → avg 4.0
    { id: 'mock-log-6', metric_id: 'mock-3', value: 3, logged_at: hoursAgo(6), session_start_at: null, created_at: now },
    { id: 'mock-log-7', metric_id: 'mock-3', value: 4, logged_at: hoursAgo(3), session_start_at: null, created_at: now },
    { id: 'mock-log-8', metric_id: 'mock-3', value: 5, logged_at: hoursAgo(1), session_start_at: null, created_at: now },
    // Previous-period entries for comparison label feature
    // Weekly metrics: daysAgo(10-12) always lands in the previous Mon–Sun week
    { id: 'mock-prev-1', metric_id: 'mock-1', value: 1, logged_at: daysAgo(10), session_start_at: null, created_at: now },
    { id: 'mock-prev-2', metric_id: 'mock-1', value: 1, logged_at: daysAgo(11), session_start_at: null, created_at: now },
    { id: 'mock-prev-3', metric_id: 'mock-1', value: 1, logged_at: daysAgo(12), session_start_at: null, created_at: now },
    { id: 'mock-prev-4', metric_id: 'mock-2', value: 20, logged_at: daysAgo(10), session_start_at: daysAgo(10), created_at: now },
    { id: 'mock-prev-7', metric_id: 'mock-5', value: 4, logged_at: daysAgo(10), session_start_at: new Date(Date.now() - 10 * 86_400_000 - 105 * 60_000).toISOString(), created_at: now },
    // Monthly metric: daysAgo(35-36) always lands in the previous calendar month
    { id: 'mock-prev-5', metric_id: 'mock-3', value: 7, logged_at: daysAgo(35), session_start_at: null, created_at: now },
    { id: 'mock-prev-6', metric_id: 'mock-3', value: 8, logged_at: daysAgo(36), session_start_at: null, created_at: now },
    // Feedback given — logged three to six weeks ago, nothing since
    ...[21, 28, 35, 42].map((d) => ({ id: `mock-feedback-${d}`, metric_id: 'mock-7', value: 3, logged_at: daysAgo(d), session_start_at: null, created_at: now })),
    // Yearly total: one entry just now, so it's always in this year
    { id: 'mock-savings-1', metric_id: 'mock-8', value: 350, logged_at: hoursAgo(0), session_start_at: null, created_at: now },
    // Latest number: the value is the most recent, even from an earlier year
    { id: 'mock-retention-1', metric_id: 'mock-9', value: 70, logged_at: daysAgo(380), session_start_at: null, created_at: now },
    { id: 'mock-retention-2', metric_id: 'mock-9', value: 72.5, logged_at: daysAgo(370), session_start_at: null, created_at: now },
    // Morning Routine checklist — items 0 (Workout) and 1 (Vitamins) checked in current period
    { id: stableChecklistItemId('mock-4', 0, checklistPeriodStart), metric_id: 'mock-4', value: 0.25, logged_at: hoursAgo(2), session_start_at: null, created_at: now },
    { id: stableChecklistItemId('mock-4', 1, checklistPeriodStart), metric_id: 'mock-4', value: 0.25, logged_at: hoursAgo(1), session_start_at: null, created_at: now },
  ];
}

function ensureSeeded(): void {
  if (storage.getBoolean(SEEDED_KEY)) return;
  storage.set(METRICS_KEY, JSON.stringify(buildSeedMetrics()));
  storage.set(ENTRIES_KEY, JSON.stringify(buildSeedEntries()));
  storage.set(SEEDED_KEY, true);
}

function readMetrics(): Metric[] {
  ensureSeeded();
  const raw = storage.getString(METRICS_KEY);
  return raw ? (JSON.parse(raw) as Metric[]) : [];
}

function writeMetrics(metrics: Metric[]): void {
  storage.set(METRICS_KEY, JSON.stringify(metrics));
}

function readEntries(): LogEntry[] {
  ensureSeeded();
  const raw = storage.getString(ENTRIES_KEY);
  return raw ? (JSON.parse(raw) as LogEntry[]) : [];
}

function writeEntries(entries: LogEntry[]): void {
  storage.set(ENTRIES_KEY, JSON.stringify(entries));
}

/** When each mock why message was sent, by id. */
function readWhySent(): Record<string, string> {
  const raw = storage.getString(WHY_SENT_KEY);
  return raw ? (JSON.parse(raw) as Record<string, string>) : {};
}

export const localDb = {
  fetchMetrics(): Metric[] {
    return readMetrics();
  },

  fetchGoals(): Goal[] {
    return MOCK_GOALS;
  },

  fetchWhyMessages(): WhyMessage[] {
    const sent = readWhySent();
    return MOCK_WHY_MESSAGES.map((m) => ({ ...m, sent_at: sent[m.id] ?? null }));
  },

  markWhyMessageSent(id: string, sentAt: string): void {
    storage.set(WHY_SENT_KEY, JSON.stringify({ ...readWhySent(), [id]: sentAt }));
  },

  createMetric(name: string, type: MetricType, timeframe: MetricTimeframe, source: MetricSource = 'user', checklistItems?: string[]): Metric {
    const metrics = readMetrics();
    const nextOrder = metrics.length > 0 ? Math.max(...metrics.map((m) => m.display_order)) + 1 : 0;
    const metric: Metric = {
      id: `local-${Date.now()}`,
      name,
      type,
      timeframe,
      source,
      display_order: nextOrder,
      created_at: new Date().toISOString(),
      checklist_items: checklistItems ?? null,
      status: 'active',
    };
    writeMetrics([...metrics, metric]);
    return metric;
  },

  fetchPeriodEntries(metricId: string, periodStart: Date, periodEnd: Date): EntryValue[] {
    return readEntries()
      .filter(
        (e) =>
          e.metric_id === metricId &&
          new Date(e.logged_at) >= periodStart &&
          new Date(e.logged_at) < periodEnd
      )
      .map((e) => ({ value: e.value, logged_at: e.logged_at }));
  },

  insertLogEntry(entry: PendingLogEntry): void {
    const entries = readEntries();
    if (entries.some((e) => e.id === entry.id)) return; // idempotent
    writeEntries([
      ...entries,
      { ...entry, created_at: new Date().toISOString() },
    ]);
  },

  deleteLogEntriesForPeriod(metricId: string, periodStart: Date, periodEnd: Date): void {
    const entries = readEntries();
    writeEntries(
      entries.filter(
        (e) =>
          !(
            e.metric_id === metricId &&
            new Date(e.logged_at) >= periodStart &&
            new Date(e.logged_at) < periodEnd
          )
      )
    );
  },

  fetchPeriodLogEntries(metricId: string, periodStart: Date, periodEnd: Date): LogEntry[] {
    return readEntries()
      .filter(
        (e) =>
          e.metric_id === metricId &&
          new Date(e.logged_at) >= periodStart &&
          new Date(e.logged_at) < periodEnd
      )
      .sort((a, b) => new Date(b.logged_at).getTime() - new Date(a.logged_at).getTime());
  },

  upsertNudge(row: NudgeRow): void {
    const raw = storage.getString(NUDGES_KEY);
    const rows = raw ? (JSON.parse(raw) as NudgeRow[]) : [];
    storage.set(NUDGES_KEY, JSON.stringify([...rows.filter((r) => r.id !== row.id), row]));
  },

  deleteLogEntry(id: string): void {
    writeEntries(readEntries().filter((e) => e.id !== id));
  },
};
