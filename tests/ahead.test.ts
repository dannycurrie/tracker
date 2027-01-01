import { describe, expect, it } from 'vitest';
import { entry, metric, nudge, plan, summarise } from './helpers';

const LAST_WEEK = '2026-10-07T12:00';
const THIS_WEEK = '2026-10-13T12:00';
const NOW = '2026-10-14T09:00'; // Wednesday

/** Entries for a metric whose totals are `last` in the week of the 5th and `current` in the week of the 12th. */
function weeks(last: number, current: number, metricId = 'reading') {
  return [entry(metricId, LAST_WEEK, last), entry(metricId, THIS_WEEK, current)];
}

describe('planNudges: Ahead', () => {
  it('nudges once this week’s total is above last week’s', () => {
    expect(summarise(plan({ now: NOW, entries: weeks(3, 4) }))).toEqual([
      'Wed 14 17:30 reading ahead',
    ]);
  });

  it.each([
    ['equal to', 3],
    ['below', 2],
  ])('stays quiet when this week’s total is %s last week’s', (_, current) => {
    expect(plan({ now: NOW, entries: weeks(3, current) })).toEqual([]);
  });

  it('compares totals, not single entries or how many there are', () => {
    const entries = [
      entry('reading', LAST_WEEK, 5),
      entry('reading', '2026-10-12T08:00', 3),
      entry('reading', THIS_WEEK, 3),
    ];
    expect(plan({ now: NOW, entries })).toHaveLength(1);
    const manySmall = [entry('reading', LAST_WEEK, 7), ...entries.slice(1)];
    expect(plan({ now: NOW, entries: manySmall })).toEqual([]);
  });

  it('stays quiet when last week’s total was zero', () => {
    expect(plan({ now: NOW, entries: [entry('reading', THIS_WEEK, 4)] })).toEqual([]);
    expect(plan({ now: NOW, entries: weeks(0, 4) })).toEqual([]);
  });

  it('looks only at last week, not the week before it', () => {
    const entries = [entry('reading', '2026-10-04T23:59', 1), entry('reading', THIS_WEEK, 4)];
    expect(plan({ now: NOW, entries })).toEqual([]);
  });

  it.each(['cumulative', 'timed', 'pomodoro'] as const)('applies to %s metrics', (type) => {
    const planned = plan({ now: NOW, metrics: [metric({ type })], entries: weeks(3, 4) });
    expect(planned.map((n) => n.rule)).toEqual(['ahead']);
  });

  it.each(['average', 'checklist'] as const)('never applies to %s metrics', (type) => {
    const entries = [...weeks(3, 4), entry('reading', '2026-10-12T08:00', 4)];
    expect(plan({ now: NOW, metrics: [metric({ type })], entries })).toEqual([]);
  });

  it('names the metric and carries its facts, with no buttons', () => {
    const [first] = plan({ now: NOW, entries: weeks(3, 4) });
    expect(first.message).toContain('Reading');
    expect(first).toMatchObject({ facts: { thisWeek: 4, lastWeek: 3 }, source: 'rules' });
    expect(first.actions).toEqual([]);
  });
});

describe('planNudges: Ahead once a week', () => {
  const monday = nudge('reading', 'ahead', '2026-10-12T17:30');

  it('isn’t planned again for that metric the same week', () => {
    const state = { nudges: [monday] };
    expect(plan({ now: NOW, entries: weeks(3, 9), state })).toEqual([]);
  });

  it('is allowed again the next week', () => {
    // Sunday the 11th was last week, three days before.
    const state = { nudges: [nudge('reading', 'ahead', '2026-10-11T17:30')] };
    expect(plan({ now: NOW, entries: weeks(3, 4), state })).toHaveLength(1);
  });

  it('still goes out for another metric', () => {
    const metrics = [metric(), metric({ id: 'homework', name: 'Homework', display_order: 1 })];
    const entries = [...weeks(3, 9), ...weeks(3, 4, 'homework')];
    const state = { nudges: [monday] };
    expect(summarise(plan({ now: NOW, metrics, entries, state }))).toEqual([
      'Wed 14 17:30 homework ahead',
    ]);
  });

  it('isn’t held back by a different nudge about the metric that week', () => {
    const state = { nudges: [nudge('reading', 'nothing_yet', '2026-10-14T17:30')] };
    const entries = [entry('reading', LAST_WEEK, 3), entry('reading', '2026-10-14T20:00', 4)];
    expect(summarise(plan({ now: '2026-10-15T09:00', entries, state }))[0]).toBe(
      'Thu 15 17:30 reading ahead'
    );
  });
});

describe('planNudges: Ahead against other rules', () => {
  it('gives way to Nothing yet about another metric, even one lower in the display order', () => {
    const metrics = [metric(), metric({ id: 'homework', name: 'Homework', display_order: 1 })];
    const [first] = summarise(plan({ now: NOW, metrics, entries: weeks(3, 4) }));
    expect(first).toBe('Wed 14 17:30 homework nothing_yet');
  });
});

describe('planNudges: when Ahead goes out', () => {
  it('is planned for the next nudge time only', () => {
    const planned = summarise(plan({ now: '2026-10-13T13:00', entries: weeks(3, 4) }));
    expect(planned).toEqual(['Tue 13 17:30 reading ahead']);
  });

  it('waits until tomorrow when the log comes after 17:30', () => {
    const entries = [entry('reading', LAST_WEEK, 3), entry('reading', '2026-10-13T19:00', 4)];
    expect(summarise(plan({ now: '2026-10-13T19:01', entries }))).toEqual([
      'Wed 14 17:30 reading ahead',
    ]);
  });

  it('waits until tomorrow when today’s nudge has gone out', () => {
    const state = { nudges: [nudge('homework', 'nothing_yet', '2026-10-14T12:30')] };
    expect(summarise(plan({ now: '2026-10-14T13:00', entries: weeks(3, 4), state }))).toEqual([
      'Thu 15 17:30 reading ahead',
    ]);
  });

  it('goes out on Sunday, but is dropped when the log comes after 17:30 that day', () => {
    const entries = [entry('reading', LAST_WEEK, 3), entry('reading', '2026-10-18T16:00', 4)];
    const isAhead = (now: string) => plan({ now, entries }).some((n) => n.rule === 'ahead');
    expect(isAhead('2026-10-18T17:00')).toBe(true);
    expect(isAhead('2026-10-18T19:00')).toBe(false);
  });
});

describe('planNudges: Ahead wordings', () => {
  it('works through at least four before using one again', () => {
    const messages: string[] = [];
    let wording: number | null = null;
    for (let i = 0; i < 5; i++) {
      const nudges =
        wording === null ? [] : [nudge('reading', 'ahead', '2026-10-09T17:30', wording)];
      const [next] = plan({ now: NOW, entries: weeks(3, 4), state: { nudges } });
      messages.push(next.message);
      wording = next.wording;
    }
    expect(new Set(messages).size).toBeGreaterThanOrEqual(4);
    messages.slice(1).forEach((message, i) => expect(message).not.toBe(messages[i]));
  });
});
