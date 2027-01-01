import { describe, expect, it } from 'vitest';
import { entry, metric, nudge, plan, summarise } from './helpers';

const homework = metric({ id: 'homework', name: 'Homework', display_order: 1 });

describe('planNudges: Nothing yet', () => {
  it('nudges from Wednesday to Sunday at 17:30 when nothing is logged this week', () => {
    expect(summarise(plan({ now: '2026-10-12T09:00' }))).toEqual([
      'Wed 14 17:30 reading nothing_yet',
      'Thu 15 17:30 reading nothing_yet',
      'Fri 16 17:30 reading nothing_yet',
      'Sat 17 17:30 reading nothing_yet',
      'Sun 18 17:30 reading nothing_yet',
    ]);
  });

  it('plans across the week boundary, assuming nothing more gets logged', () => {
    const entries = [entry('reading', '2026-10-15T12:00')];
    // Logged this week, so nothing until next Wednesday.
    expect(summarise(plan({ now: '2026-10-16T09:00', entries }))).toEqual([
      'Wed 21 17:30 reading nothing_yet',
      'Thu 22 17:30 reading nothing_yet',
    ]);
  });

  it('counts an entry just after Monday 00:00, but not one just before', () => {
    const now = '2026-10-14T09:00';
    expect(plan({ now, entries: [entry('reading', '2026-10-12T00:00')] })).toEqual([]);
    expect(plan({ now, entries: [entry('reading', '2026-10-11T23:59:59')] })).toHaveLength(5);
  });

  it('keeps to 17:30 and Monday 00:00 local time when the clocks change', () => {
    const planned = plan({ now: '2026-10-24T09:00' });
    expect(planned.map((n) => n.sendAt)).toEqual([
      '2026-10-24T16:30:00.000Z',
      '2026-10-25T17:30:00.000Z',
      '2026-10-28T17:30:00.000Z',
      '2026-10-29T17:30:00.000Z',
      '2026-10-30T17:30:00.000Z',
    ]);
    // 23:30 UTC on Sunday the 25th is still Sunday, now that the clocks are back.
    const sunday = [entry('reading', '2026-10-25T23:30:00Z')];
    expect(plan({ now: '2026-10-28T09:00', entries: sunday })).not.toEqual([]);
  });

  it('applies to average and checklist metrics too', () => {
    for (const type of ['average', 'checklist'] as const) {
      expect(plan({ now: '2026-10-14T09:00', metrics: [metric({ type })] })).toHaveLength(5);
    }
  });

  it('names the metric and carries both buttons and its facts', () => {
    const [first] = plan({ now: '2026-10-14T09:00' });
    expect(first.message).toContain('Reading');
    expect(first).toMatchObject({
      goalId: null,
      facts: { thisWeek: 0 },
      actions: ['yes', 'not_this_week'],
      source: 'rules',
    });
  });
});

describe('planNudges: which metrics', () => {
  it.each([
    ['nudges switched off', { nudges_enabled: false }],
    ['cached before the column existed', { nudges_enabled: undefined }],
    ['monthly', { timeframe: 'monthly' }],
    ['inactive', { status: 'inactive' }],
  ] as const)('ignores a metric that is %s', (_, overrides) => {
    expect(plan({ now: '2026-10-14T09:00', metrics: [metric(overrides)] })).toEqual([]);
  });

  it('sends one a day, starting with the lowest display order and alternating', () => {
    const planned = plan({ now: '2026-10-14T09:00', metrics: [homework, metric()] });
    expect(planned.map((n) => n.metricId)).toEqual([
      'reading',
      'homework',
      'reading',
      'homework',
      'reading',
    ]);
  });

  it('passes over the metric that was nudged yesterday', () => {
    const state = { nudges: [nudge('reading', 'nothing_yet', '2026-10-14T17:30')] };
    const planned = plan({ now: '2026-10-15T09:00', metrics: [metric(), homework], state });
    expect(planned[0].metricId).toBe('homework');
  });

  it('nudges the same metric two days running when no other qualifies', () => {
    const state = { nudges: [nudge('reading', 'nothing_yet', '2026-10-14T17:30')] };
    expect(plan({ now: '2026-10-15T09:00', state })[0].metricId).toBe('reading');
  });
});

describe('planNudges: today', () => {
  it('plans nothing more today once a nudge has gone out', () => {
    const state = { nudges: [nudge('homework', 'nothing_yet', '2026-10-14T17:30')] };
    const planned = plan({ now: '2026-10-14T17:31', state });
    expect(summarise(planned)[0]).toBe('Thu 15 17:30 reading nothing_yet');
  });

  it('still counts it after the clock moves back, such as when travelling', () => {
    const state = { nudges: [nudge('homework', 'nothing_yet', '2026-10-14T12:30')] };
    expect(summarise(plan({ now: '2026-10-14T13:00', state }))[0]).toMatch(/^Thu 15/);
  });

  it('waits until tomorrow when 17:30 has passed without a nudge', () => {
    expect(summarise(plan({ now: '2026-10-14T17:30' }))[0]).toMatch(/^Thu 15/);
  });

  it('ignores pending nudges from the plan being replaced', () => {
    const now = '2026-10-14T09:00';
    const state = { nudges: [nudge('reading', 'nothing_yet', '2026-10-14T17:30', 2)] };
    expect(plan({ now, state })).toEqual(plan({ now }));
  });
});

describe('planNudges: wordings', () => {
  it('never repeats the wording used the time before', () => {
    const planned = plan({ now: '2026-10-14T09:00' });
    const messages = planned.map((n) => n.message);
    expect(new Set(messages).size).toBeGreaterThanOrEqual(4);
    messages.slice(1).forEach((message, i) => expect(message).not.toBe(messages[i]));
  });

  it('carries on from the last one sent, even in an earlier week', () => {
    const [fresh] = plan({ now: '2026-10-14T09:00' });
    const state = {
      nudges: [
        nudge('reading', 'nothing_yet', '2026-10-09T17:30', fresh.wording),
        nudge('reading', 'nothing_yet', '2026-10-08T17:30', fresh.wording + 1),
      ],
    };
    expect(plan({ now: '2026-10-14T09:00', state })[0].message).not.toBe(fresh.message);
  });
});
