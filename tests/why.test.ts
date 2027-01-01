import { describe, expect, it } from 'vitest';
import { planNudges } from '../src/pulseCheck/planner';
import { NudgeState } from '../src/pulseCheck/types';
import { Goal, LogEntry, Metric, WhyMessage } from '../src/types';
import { canShowProgress, describeAmount } from '../src/utils/recentProgress';
import { entry, metric, nudge, state, summarise } from './helpers';

// Thursday 14 January 2027. The next Monday is the 18th.
const THURSDAY = '2027-01-14T10:00';

const goal = (id: string, overrides: Partial<Goal> = {}): Goal => ({
  id, name: id, year: 2027, display_order: 0, why: 'because', nudges_enabled: true, ...overrides,
});
const message = (id: string, goalId: string, overrides: Partial<WhyMessage> = {}): WhyMessage => ({
  id, goal_id: goalId, why: 'because', kind: 'any_time', metric_id: null, message: `About ${goalId}.`,
  created_at: '2027-01-01T06:00:00Z', sent_at: null, ...overrides,
});
const progress = (id: string, goalId: string, metricId: string) =>
  message(id, goalId, { kind: 'recent_progress', metric_id: metricId, message: 'Last week: {amount}.' });
const reading = (overrides: Partial<Metric> = {}) =>
  metric({ id: 'reading', goal_id: 'a', nudges_enabled: false, ...overrides });

function planWhy(input: {
  goals?: Goal[]; messages?: WhyMessage[]; metrics?: Metric[]; entries?: LogEntry[];
  state?: Partial<NudgeState>; now?: string;
}) {
  return planNudges({
    metrics: input.metrics ?? [],
    entries: input.entries ?? [],
    why: { goals: input.goals ?? [goal('a')], messages: input.messages ?? [message('m1', 'a')] },
    state: state(input.state),
    now: new Date(input.now ?? THURSDAY),
  });
}
const sentWhy = (goalId: string, sendAt: string, whyMessageId: string) => ({
  ...nudge('x', 'why', sendAt), metricId: null, goalId, facts: { whyMessageId },
});

describe('when a why nudge goes out', () => {
  it('goes out once, on Monday at 08:00, without buttons', () => {
    const plan = planWhy({});
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({
      metricId: null, goalId: 'a', rule: 'why', source: 'claude', message: 'About a.', actions: [],
      facts: { whyMessageId: 'm1' }, sendAt: new Date('2027-01-18T08:00').toISOString(),
    });
  });

  // Nothing logged, so Nothing yet fires from Wednesday; an unlogged yearly target gives Monday a milestone.
  const savings = metric({ id: 'savings', type: 'cumulative', timeframe: 'yearly', target: 100 });
  const saved = [entry('savings', '2027-01-16T10:00', 10)];
  it("takes Monday's place, and the milestone that would have gone out waits", () => {
    const now = '2027-01-17T20:00';
    const withWhy = planWhy({ metrics: [savings], entries: saved, now });
    expect(summarise(withWhy)).toEqual(['Mon 18 08:00 null why', 'Tue 19 17:30 savings milestone']);
    const without = planWhy({ metrics: [savings], entries: saved, now, messages: [] });
    expect(summarise(without)).toEqual(['Mon 18 17:30 savings milestone']);
  });

  it('leaves Monday to the other rules once 08:00 has passed', () => {
    const plan = planWhy({ metrics: [savings], entries: saved, now: '2027-01-18T09:00' });
    expect(summarise(plan)).toEqual(['Mon 18 17:30 savings milestone']);
  });

  it('sends nothing more on a Monday that has had its why nudge', () => {
    const nudges = [sentWhy('a', '2027-01-18T08:00', 'm0')];
    const plan = planWhy({ metrics: [savings], entries: saved, now: '2027-01-18T09:00', state: { nudges } });
    expect(summarise(plan)).toEqual(['Tue 19 17:30 savings milestone']);
  });
});

describe('which goal and message', () => {
  const goals = [goal('a', { display_order: 0 }), goal('b', { display_order: 1 }), goal('c', { display_order: 2 })];
  const chosen = (input: Parameters<typeof planWhy>[0]) => planWhy(input)[0]?.facts.whyMessageId;

  it('rotates: never sent first, then the longest wait, counting device and database', () => {
    const messages = [message('a2', 'a'), message('b2', 'b'), message('c2', 'c')];
    expect(chosen({ goals, messages })).toBe('a2');
    const a1 = message('a1', 'a', { sent_at: '2027-01-04T08:00:00Z' });
    expect(chosen({ goals, messages: [a1, ...messages] })).toBe('b2');
    const nudges = [sentWhy('b', '2027-01-11T08:00', 'b1')];
    expect(chosen({ goals, messages: [a1, ...messages], state: { nudges } })).toBe('c2');
    const c1 = message('c1', 'c', { sent_at: '2027-01-05T08:00:00Z' });
    expect(chosen({ goals, messages: [a1, c1, ...messages], state: { nudges } })).toBe('a2');
  });

  it('never uses a message twice, even before the database knows it was sent', () => {
    const nudges = [sentWhy('a', '2027-01-11T08:00', 'm1')];
    expect(planWhy({ state: { nudges } })).toEqual([]);
    expect(planWhy({ messages: [message('m1', 'a', { sent_at: '2027-01-11T08:00:00Z' })] })).toEqual([]);
  });

  it.each([
    ['nudges are off', goal('a', { nudges_enabled: false })],
    ['the column is missing from an old cache', goal('a', { nudges_enabled: undefined })],
    ['the reason has changed', goal('a', { why: 'something else' })],
    ['the reason was removed', goal('a', { why: null })],
    ['the goal is for another year', goal('a', { year: 2026 })],
  ])('sends nothing if %s', (_, only) => {
    expect(planWhy({ goals: [only] })).toEqual([]);
  });

  it('passes over a goal with nothing suitable', () => {
    expect(chosen({ goals, messages: [progress('a1', 'a', 'reading'), message('b1', 'b')] })).toBe('b1');
  });
});

describe('claiming progress', () => {
  const messages = [message('any', 'a'), progress('did', 'a', 'reading')];

  it('uses the week before the Monday it goes out, and fills in the amount', () => {
    const entries = [
      entry('reading', '2027-01-10T20:00', 500), // the week before that
      entry('reading', '2027-01-12T20:00', 45),
      entry('reading', '2027-01-13T20:00', 20),
    ];
    const [planned] = planWhy({ messages, metrics: [reading()], entries });
    expect(planned.message).toBe('Last week: 1 hour 5 minutes.');
    expect(planned.facts).toEqual({ whyMessageId: 'did', lastWeek: 65 });
  });

  it('claims nothing without entries last week', () => {
    const entries = [entry('reading', '2027-01-10T20:00', 500)];
    expect(planWhy({ messages, metrics: [reading()], entries })[0].message).toBe('About a.');
  });

  it("doesn't use a metric that moved to another goal, or one in pounds", () => {
    const entries = [entry('reading', '2027-01-12T20:00', 45)];
    for (const changed of [{ goal_id: 'b' }, { type: 'cumulative', unit: '£' } as const]) {
      const [planned] = planWhy({ messages, metrics: [reading(changed)], entries });
      expect(planned.message).toBe('About a.');
    }
  });

  it.each([
    ['timed', 1, '1 minute'], ['timed', 60, '1 hour'], ['timed', 125, '2 hours 5 minutes'],
    ['pomodoro', 3, '3 pomodoros'],
    ['cumulative', 1, 'once'], ['cumulative', 2, 'twice'], ['cumulative', 4, '4 times'],
  ] as const)('describes %s %d as "%s"', (type, total, text) => {
    expect(describeAmount(metric({ type }), total)).toBe(text);
  });

  it('only allows weekly totals that are not money or percentages', () => {
    const allowed = (o: Partial<Metric>) => canShowProgress(metric(o));
    expect(allowed({})).toBe(true);
    expect(allowed({ type: 'cumulative', unit: 'km' })).toBe(true);
    const refused: Partial<Metric>[] = [
      { timeframe: 'yearly' }, { type: 'average' }, { type: 'checklist' }, { type: 'latest' },
      { unit: '£' }, { unit: '%' }, { status: 'inactive' },
    ];
    expect(refused.filter(allowed)).toEqual([]);
  });
});
