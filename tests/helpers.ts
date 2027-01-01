import { planNudges } from '../src/pulseCheck/planner';
import { NudgeRule, NudgeState, ScheduledNudge } from '../src/pulseCheck/types';
import { LogEntry, Metric } from '../src/types';

// Times without an offset are local. vitest.config.mjs pins Europe/London.
// October 2026: Monday is the 5th, 12th, 19th and 26th. Clocks go back on Sunday the 25th.

export function metric(overrides: Partial<Metric> = {}): Metric {
  return {
    id: 'reading',
    name: 'Reading',
    type: 'timed',
    timeframe: 'weekly',
    source: 'user',
    display_order: 0,
    created_at: '2026-01-01T09:00:00Z',
    checklist_items: null,
    status: 'active',
    nudges_enabled: true,
    ...overrides,
  };
}

export function entry(metricId: string, loggedAt: string, value = 1): LogEntry {
  const iso = new Date(loggedAt).toISOString();
  return {
    id: `${metricId}@${iso}`,
    metric_id: metricId,
    value,
    logged_at: iso,
    session_start_at: null,
    created_at: iso,
  };
}

/** A nudge already scheduled on the device. It has gone out if `sendAt` is before the test's now. */
export function nudge(
  metricId: string,
  rule: NudgeRule,
  sendAt: string,
  wording = 0
): ScheduledNudge {
  return {
    id: `${metricId}@${sendAt}`,
    metricId,
    goalId: null,
    rule,
    facts: {},
    message: '',
    actions: [],
    sendAt: new Date(sendAt).toISOString(),
    source: 'rules',
    wording,
  };
}

export function state(overrides: Partial<NudgeState> = {}): NudgeState {
  return { nudges: [], followUps: [], silences: {}, ...overrides };
}

export function plan(input: {
  now: string;
  metrics?: Metric[];
  entries?: LogEntry[];
  state?: Partial<NudgeState>;
}) {
  return planNudges({
    metrics: input.metrics ?? [metric()],
    entries: input.entries ?? [],
    state: state(input.state),
    now: new Date(input.now),
  });
}

/** "Wed 14 17:30 reading nothing_yet", so tests can compare whole plans at a glance. */
export function summarise(nudges: ReturnType<typeof plan>): string[] {
  return nudges.map((n) => {
    const at = new Date(n.sendAt);
    const day = at
      .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })
      .replace(',', '');
    const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return `${day} ${time} ${n.metricId} ${n.rule}`;
  });
}
