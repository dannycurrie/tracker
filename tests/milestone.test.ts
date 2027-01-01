import { describe, expect, it } from 'vitest';
import { withoutExpired } from '../src/pulseCheck/retention';
import { ScheduledNudge } from '../src/pulseCheck/types';
import { Metric } from '../src/types';
import { entry, metric, nudge, plan, state, summarise } from './helpers';

const NOW = '2026-10-14T09:00'; // Wednesday

function jars(overrides: Partial<Metric> = {}): Metric {
  return metric({
    id: 'jars',
    name: 'Jam jars',
    type: 'cumulative',
    timeframe: 'yearly',
    target: 2000,
    ...overrides,
  });
}

const logged = (value: number, at = '2026-03-02T12:00') => entry('jars', at, value);

function sent(percent: number, sendAt: string, wording = 0): ScheduledNudge {
  return { ...nudge('jars', 'milestone', sendAt, wording), facts: { percent } };
}

/** The marks planned for a yearly metric on its own. */
function marks(
  values: number[],
  { nudges = [], ...overrides }: Partial<Metric> & { nudges?: ScheduledNudge[] } = {}
) {
  const entries = values.map((value, i) => logged(value, `2026-03-02T12:00:${10 + i}`));
  return plan({ now: NOW, metrics: [jars(overrides)], entries, state: { nudges } }).map(
    (n) => n.facts.percent
  );
}

describe('planNudges: Milestone marks', () => {
  it('is planned once, for the next nudge time, when a mark is crossed', () => {
    const planned = plan({ now: NOW, metrics: [jars()], entries: [logged(250)] });
    expect(summarise(planned)).toEqual(['Wed 14 17:30 jars milestone']);
    expect(planned[0].facts).toEqual({ percent: 10, total: 250, target: 2000 });
  });

  it('sends only the highest mark when several are passed at once', () => {
    expect(marks([250, 700], { nudges: [sent(10, '2026-03-02T17:30')] })).toEqual([40]);
  });

  it('counts landing exactly on a mark', () => {
    expect(marks([600])).toEqual([30]);
    expect(marks([599])).toEqual([20]);
  });

  it.each([
    [[0.1, 0.2], 1, 30],
    [Array(8).fill(0.1), 1, 80], // adds up to just under 0.8
    [[0.07], 0.1, 70],
    [Array(10).fill(0.1), 1, 100], // adds up to just under 1
  ])('allows for floating point: %j of %d is %d%%', (values, target, percent) => {
    expect(marks(values, { target })).toEqual([percent]);
  });

  it('stays quiet below 10% and with nothing logged', () => {
    expect(marks([199])).toEqual([]);
    expect(marks([])).toEqual([]);
  });

  it('stops at 100%', () => {
    expect(marks([2700])).toEqual([100]);
    expect(marks([2700], { nudges: [sent(100, '2026-06-01T17:30')] })).toEqual([]);
  });

  it('isn’t sent again after entries are deleted and logged again', () => {
    const nudges = [sent(30, '2026-03-02T17:30')];
    expect(marks([300], { nudges })).toEqual([]);
    expect(marks([300, 320], { nudges })).toEqual([]);
    expect(marks([300, 500], { nudges })).toEqual([40]);
  });

  it('goes by the highest mark sent, not the latest', () => {
    const nudges = [sent(50, '2026-03-02T17:30'), sent(20, '2026-04-02T17:30')];
    expect(marks([900], { nudges })).toEqual([]);
  });

  it('ignores marks sent for another metric', () => {
    const other = { ...sent(90, '2026-03-02T17:30'), metricId: 'kites' };
    expect(marks([600], { nudges: [other] })).toEqual([30]);
  });
});

describe('planNudges: Milestones across years', () => {
  it('starts again in a new year', () => {
    const planned = plan({
      now: '2027-01-04T09:00',
      metrics: [jars()],
      entries: [logged(1900, '2026-12-31T23:59'), logged(250, '2027-01-01T00:00')],
      state: { nudges: [sent(90, '2026-12-31T17:30')] },
    });
    expect(planned.map((n) => n.facts)).toEqual([{ percent: 10, total: 250, target: 2000 }]);
  });

  it('doesn’t carry the old year’s total past 31 December', () => {
    const input = { metrics: [jars()], entries: [logged(900, '2026-12-31T08:00')] };
    expect(summarise(plan({ ...input, now: '2026-12-31T09:00' }))).toEqual([
      'Thu 31 17:30 jars milestone',
    ]);
    // The next nudge time is in the new year.
    expect(plan({ ...input, now: '2026-12-31T18:00' })).toEqual([]);
  });

  it('judges each day of a plan by its own year', () => {
    const planned = plan({
      now: '2026-12-30T09:00',
      metrics: [jars()],
      entries: [logged(900), logged(300, '2027-01-01T08:00')],
    });
    expect(summarise(planned)).toEqual([
      'Wed 30 17:30 jars milestone',
      'Fri 1 17:30 jars milestone',
    ]);
    expect(planned.map((n) => n.facts.percent)).toEqual([40, 10]);
  });
});

describe('planNudges: which metrics have milestones', () => {
  it.each(['cumulative', 'timed', 'pomodoro'] as const)('applies to %s metrics', (type) => {
    expect(marks([600], { type })).toEqual([30]);
  });

  it.each<[string, Partial<Metric>]>([
    ['no target', { target: null }],
    ['a target missing from the cache', { target: undefined }],
    ['a target of zero', { target: 0 }],
    ['the average type', { type: 'average' }],
    ['the checklist type', { type: 'checklist' }],
    ['the latest type', { type: 'latest' }],
    ['nudges switched off', { nudges_enabled: false }],
    ['inactive status', { status: 'inactive' }],
  ])('never applies with %s', (_, overrides) => {
    expect(marks([600], overrides)).toEqual([]);
  });

  it.each(['weekly', 'monthly'] as const)('never applies to %s metrics', (timeframe) => {
    const entries = [logged(600, '2026-10-13T12:00')];
    expect(plan({ now: NOW, metrics: [jars({ timeframe })], entries })).toEqual([]);
  });

  it('is the only rule for yearly metrics', () => {
    // As a weekly metric, each of these would be nudged by another rule.
    const quiet = ['08-31', '09-07', '09-14', '09-21'].map((day) =>
      logged(40, `2026-${day}T12:00`)
    );
    const ahead = [logged(1, '2026-10-07T12:00'), logged(2, '2026-10-13T12:00')];
    for (const [entries, rule] of [
      [[], 'nothing_yet'],
      [quiet, 'stalled'],
      [ahead, 'ahead'],
    ] as const) {
      const planned = (timeframe: Metric['timeframe']) =>
        plan({ now: NOW, metrics: [jars({ timeframe })], entries: [...entries] });
      expect(planned('weekly')[0].rule).toBe(rule);
      expect(planned('yearly')).toEqual([]);
    }
  });
});

describe('planNudges: Milestone against other rules', () => {
  const reading = metric({ display_order: 1 });
  const kites = metric({ id: 'kites', name: 'Kites', display_order: 2 });

  it('gives way to Nothing yet and waits for the next free day, once', () => {
    const planned = plan({ now: NOW, metrics: [jars(), reading, kites], entries: [logged(600)] });
    expect(summarise(planned)).toEqual([
      'Wed 14 17:30 reading nothing_yet',
      'Thu 15 17:30 kites nothing_yet',
      'Fri 16 17:30 reading nothing_yet',
      'Sat 17 17:30 kites nothing_yet',
      'Sun 18 17:30 reading nothing_yet',
      'Mon 19 17:30 jars milestone',
    ]);
  });

  it('comes before Ahead, even about a metric higher in the display order', () => {
    const entries = [
      logged(600),
      entry('reading', '2026-10-07T12:00', 3),
      entry('reading', '2026-10-13T12:00', 4),
    ];
    const metrics = [metric(), jars({ display_order: 1 })];
    expect(summarise(plan({ now: NOW, metrics, entries }))).toEqual([
      'Wed 14 17:30 jars milestone',
    ]);
  });
});

describe('planNudges: Milestone messages', () => {
  /** The message for each wording in turn, until the first comes round again. */
  function messagesAt(percent: number, name = 'Jam jars'): string[] {
    const messages: string[] = [];
    let nudges: ScheduledNudge[] = [];
    for (;;) {
      const total = (4321 * percent) / 100 + 3;
      const metrics = [jars({ name, target: 4321 })];
      const [next] = plan({ now: NOW, metrics, entries: [logged(total)], state: { nudges } });
      expect(next.facts.percent).toBe(percent);
      if (messages.includes(next.message)) return messages;
      messages.push(next.message);
      // Sent last year, so the mark is free again but the wording was the last used.
      nudges = [sent(percent, '2025-12-01T17:30', next.wording)];
    }
  }

  it.each([10, 50, 100])('has at least four at %d%%, with the name and percentage', (percent) => {
    const messages = messagesAt(percent);
    expect(messages.length).toBeGreaterThanOrEqual(4);
    for (const message of messages) {
      expect(message).toContain('Jam jars');
      expect(message).toContain(`${percent}%`);
      expect(message).not.toMatch(/[!']/);
    }
  });

  it.each([10, 50, 100])('never gives an amount at %d%%', (percent) => {
    for (const message of messagesAt(percent)) {
      expect(message.replace(`${percent}%`, '')).not.toMatch(/\d/);
    }
  });

  it('has its own phrasing for reaching the target', () => {
    const at50 = messagesAt(50).map((m) => m.replace('50%', '100%'));
    expect(messagesAt(100).filter((m) => at50.includes(m))).toEqual([]);
  });

  it('never repeats the wording used the time before', () => {
    const kites = jars({ id: 'kites', name: 'Jam jars', display_order: 1 });
    const entries = [logged(600), entry('kites', '2026-03-02T12:00', 600)];
    const planned = plan({ now: NOW, metrics: [jars(), kites], entries });
    expect(planned.map((n) => n.metricId)).toEqual(['jars', 'kites']);
    expect(planned[0].message).not.toBe(planned[1].message);
  });

  it('has no buttons and records the metric’s goal', () => {
    const entries = [logged(600)];
    const [withGoal] = plan({ now: NOW, metrics: [jars({ goal_id: 'goal-1' })], entries });
    expect(withGoal).toMatchObject({ goalId: 'goal-1', actions: [], source: 'rules' });
    expect(plan({ now: NOW, metrics: [jars()], entries })[0].goalId).toBeNull();
  });
});

describe('withoutExpired', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
  const kept = (nudges: ScheduledNudge[]) => withoutExpired(state({ nudges }), now).nudges;

  it('keeps milestones for 400 days, so a mark is remembered all year', () => {
    const recent = [sent(10, daysAgo(364)), sent(20, daysAgo(400))];
    expect(kept([...recent, sent(30, daysAgo(401))])).toEqual(recent);
  });

  it.each(['stalled', 'nothing_yet', 'ahead'] as const)('keeps %s nudges for 60 days', (rule) => {
    const recent = nudge('reading', rule, daysAgo(60));
    expect(kept([recent, nudge('reading', rule, daysAgo(61))])).toEqual([recent]);
  });

  it('keeps follow-ups for 60 days, and pending nudges and silences as they are', () => {
    const followUp = (days: number) => ({
      nudgeId: `n${days}`,
      metricId: 'reading',
      message: '',
      wording: 0,
      answeredAt: daysAgo(days),
      sendAt: daysAgo(days),
    });
    const before = state({
      nudges: [nudge('reading', 'ahead', daysAgo(-1))],
      followUps: [followUp(60), followUp(61)],
      silences: { reading: daysAgo(-3) },
    });
    expect(withoutExpired(before, now)).toEqual({ ...before, followUps: [followUp(60)] });
  });
});
