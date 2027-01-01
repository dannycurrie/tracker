import { describe, expect, it } from 'vitest';
import { LogEntry } from '../src/types';
import { entry, metric, nudge, plan, summarise } from './helpers';

// From Wednesday 14 October 2026, the six complete weeks start on these Mondays, oldest first.
// The first four set the usual level and the last two are the ones that may have stalled.
const MONDAYS = [
  '2026-08-31',
  '2026-09-07',
  '2026-09-14',
  '2026-09-21',
  '2026-09-28',
  '2026-10-05',
];
const THIS_MONDAY = '2026-10-12';
const NOW = '2026-10-14T09:00';

/** One entry at Monday noon for each weekly total, oldest first. A seventh is for this week. */
function weekly(totals: number[], metricId = 'reading'): LogEntry[] {
  return [...MONDAYS, THIS_MONDAY]
    .slice(0, totals.length)
    .map((monday, i) => entry(metricId, `${monday}T12:00`, totals[i]));
}

const STALLED = [10, 10, 10, 10, 4, 4];
/** Logged this week, so Nothing yet can't fire until next Wednesday. */
const STALLED_BUT_LOGGED = [...STALLED, 1];

function firstRule(input: Parameters<typeof plan>[0]) {
  return plan(input)[0]?.rule;
}

describe('planNudges: Stalled', () => {
  it('fires when each of the last two complete weeks is under half the usual level', () => {
    const [first] = plan({ now: NOW, entries: weekly([8, 12, 6, 14, 3, 4, 1]) });
    expect(summarise([first])).toEqual(['Wed 14 17:30 reading stalled']);
    expect(first).toMatchObject({
      goalId: null,
      facts: { lastWeek: 4, weekBeforeLast: 3, usual: 10 },
      actions: ['yes', 'not_this_week'],
      source: 'rules',
    });
  });

  it('fires when nothing at all was logged in the last two weeks', () => {
    const [first] = plan({ now: NOW, entries: weekly([10, 10, 10, 10]) });
    expect(first.rule).toBe('stalled');
    expect(first.facts).toEqual({ lastWeek: 0, weekBeforeLast: 0, usual: 10 });
  });

  it('fires from Monday, without waiting for Wednesday', () => {
    const [first] = plan({ now: '2026-10-12T09:00', entries: weekly(STALLED) });
    expect(summarise([first])).toEqual(['Mon 12 17:30 reading stalled']);
  });

  it.each([
    ['only last week was weak', [10, 10, 10, 10, 10, 1, 1]],
    ['only the week before last was weak', [10, 10, 10, 10, 1, 10, 1]],
    ['the two weeks are under half on average but not each', [10, 10, 10, 10, 6, 0, 1]],
    ['both weeks were exactly half', [10, 10, 10, 10, 5, 5, 1]],
    ['last week was exactly half', [10, 10, 10, 10, 4, 5, 1]],
    ['the week before last was exactly half', [10, 10, 10, 10, 5, 4, 1]],
  ])('does not fire when %s', (_, totals) => {
    // Wednesday to Sunday only: a new week would change which two weeks are compared.
    const planned = plan({ now: NOW, entries: weekly(totals) });
    expect(planned.filter((n) => n.sendAt < '2026-10-19')).toEqual([]);
  });

  it('stays quiet once this week has reached half the usual level', () => {
    // Above last week's 4, so Ahead takes its place instead of being blocked.
    expect(firstRule({ now: NOW, entries: weekly([...STALLED, 4.9]) })).toBe('stalled');
    expect(firstRule({ now: NOW, entries: weekly([...STALLED, 5]) })).toBe('ahead');
  });
});

describe('planNudges: Stalled guards', () => {
  it('needs the metric to have existed for six complete weeks', () => {
    const entries = weekly(STALLED_BUT_LOGGED);
    const createdAt = (local: string) => [metric({ created_at: new Date(local).toISOString() })];
    const oldEnough = plan({ now: NOW, entries, metrics: createdAt('2026-08-31T00:00') });
    expect(summarise(oldEnough)[0]).toBe('Wed 14 17:30 reading stalled');

    const tooNew = plan({ now: NOW, entries, metrics: createdAt('2026-08-31T00:00:01') });
    expect(tooNew.filter((n) => n.sendAt < '2026-10-19')).toEqual([]);
    // The sixth complete week ends on Sunday, so it can fire from Monday.
    expect(summarise(tooNew)[0]).toBe('Mon 19 17:30 reading stalled');
  });

  it('needs a usual level above zero', () => {
    expect(plan({ now: '2026-10-12T09:00', entries: weekly([0, 0, 0, 0, 0, 0, 1]) })).toEqual([]);
    const barelyUsed = weekly([0, 0, 0, 1, 0, 0]);
    expect(plan({ now: '2026-10-12T09:00', entries: barelyUsed })[0]).toMatchObject({
      rule: 'stalled',
      facts: { usual: 0.25 },
    });
  });

  it('leaves Nothing yet to fire when a guard fails', () => {
    const recent = [metric({ created_at: '2026-09-02T09:00:00Z' })];
    expect(firstRule({ now: NOW, entries: weekly(STALLED), metrics: recent })).toBe('nothing_yet');
    expect(firstRule({ now: NOW, entries: [] })).toBe('nothing_yet');
  });
});

describe('planNudges: Stalled metric types', () => {
  it.each(['cumulative', 'timed', 'pomodoro'] as const)('applies to %s metrics', (type) => {
    const entries = weekly(STALLED);
    expect(firstRule({ now: NOW, entries, metrics: [metric({ type })] })).toBe('stalled');
  });

  it.each(['average', 'checklist'] as const)('never applies to %s metrics', (type) => {
    // Several entries a week at first, so that a checklist's count drops as well as its values.
    const busy = MONDAYS.slice(0, 4).flatMap((monday) =>
      [13, 14, 15, 16].map((hour) => entry('reading', `${monday}T${hour}:30`, 10))
    );
    const entries = [...weekly(STALLED), ...busy];
    const planned = plan({ now: NOW, entries, metrics: [metric({ type })] });
    expect(planned.map((n) => n.rule)).toEqual(Array(5).fill('nothing_yet'));
  });
});

describe('planNudges: Stalled priority', () => {
  it('beats Nothing yet for the same metric', () => {
    // Both rules fire from Wednesday to Sunday.
    const planned = plan({ now: NOW, entries: weekly(STALLED) });
    expect(planned.slice(0, 5).map((n) => n.rule)).toEqual(Array(5).fill('stalled'));
  });

  it('beats Nothing yet for a metric with a lower display order', () => {
    const homework = metric({ id: 'homework', name: 'Homework', display_order: 5 });
    const planned = plan({
      now: NOW,
      metrics: [metric(), homework],
      entries: weekly(STALLED, 'homework'),
    });
    expect(summarise(planned).slice(0, 3)).toEqual([
      'Wed 14 17:30 homework stalled',
      'Thu 15 17:30 reading nothing_yet',
      'Fri 16 17:30 homework stalled',
    ]);
  });
});

describe('planNudges: Stalled week boundaries', () => {
  const usual = weekly([10, 10, 10, 10]);

  it('counts an entry just before Monday 00:00 in last week, and one at 00:00 in this week', () => {
    const facts = (loggedAt: string) =>
      plan({ now: NOW, entries: [...usual, entry('reading', loggedAt, 3)] })[0].facts;
    expect(facts('2026-10-11T23:59:59')).toMatchObject({ lastWeek: 3, weekBeforeLast: 0 });
    expect(facts('2026-10-12T00:00')).toMatchObject({ lastWeek: 0, weekBeforeLast: 0 });
  });

  it('splits the last two weeks from each other and from the usual four at Monday 00:00', () => {
    const facts = (loggedAt: string) =>
      plan({ now: NOW, entries: [...usual, entry('reading', loggedAt, 4)] })[0].facts;
    expect(facts('2026-10-05T00:00')).toEqual({ lastWeek: 4, weekBeforeLast: 0, usual: 10 });
    expect(facts('2026-10-04T23:59:59')).toEqual({ lastWeek: 0, weekBeforeLast: 4, usual: 10 });
    expect(facts('2026-09-28T00:00')).toEqual({ lastWeek: 0, weekBeforeLast: 4, usual: 10 });
    expect(facts('2026-09-27T23:59:59')).toEqual({ lastWeek: 0, weekBeforeLast: 0, usual: 11 });
  });

  it('leaves out anything before the six weeks', () => {
    const facts = (loggedAt: string) =>
      plan({ now: NOW, entries: [...usual, entry('reading', loggedAt, 4)] })[0].facts;
    expect(facts('2026-08-31T00:00')).toMatchObject({ usual: 11 });
    expect(facts('2026-08-30T23:59:59')).toMatchObject({ usual: 10 });
  });

  it('starts on Monday when this week turns out to be the second weak one', () => {
    const entries = weekly([10, 10, 10, 10, 10, 3, 2]);
    const planned = plan({ now: '2026-10-16T09:00', entries });
    expect(summarise(planned)).toEqual([
      'Mon 19 17:30 reading stalled',
      'Tue 20 17:30 reading stalled',
      'Wed 21 17:30 reading stalled',
      'Thu 22 17:30 reading stalled',
    ]);
    expect(planned[0].facts).toEqual({ lastWeek: 2, weekBeforeLast: 3, usual: 10 });
  });

  it('does not come back on Monday when this week recovered', () => {
    const planned = plan({ now: '2026-10-16T09:00', entries: weekly([...STALLED, 10]) });
    expect(summarise(planned)).toEqual([
      'Fri 16 17:30 reading ahead',
      'Wed 21 17:30 reading nothing_yet',
      'Thu 22 17:30 reading nothing_yet',
    ]);
  });
});

describe('planNudges: Stalled wordings', () => {
  it('names the metric, asks about tomorrow and never repeats the previous wording', () => {
    const metrics = [metric({ name: 'Cups of coffee' })];
    const messages = plan({ now: NOW, metrics, entries: weekly(STALLED) })
      .filter((n) => n.rule === 'stalled')
      .map((n) => n.message);
    expect(new Set(messages).size).toBeGreaterThanOrEqual(4);
    messages.forEach((message, i) => {
      expect(message).toContain('Cups of coffee');
      expect(message).toContain('tomorrow');
      expect(message).not.toMatch(/tonight|!/);
      expect(message).not.toBe(messages[i - 1]);
    });
  });

  it('carries on from the last Stalled wording sent, whatever other rules sent since', () => {
    const entries = weekly(STALLED);
    const [fresh] = plan({ now: NOW, entries });
    const state = {
      nudges: [
        nudge('reading', 'stalled', '2026-10-12T17:30', fresh.wording),
        nudge('reading', 'nothing_yet', '2026-10-13T17:30', 3),
      ],
    };
    expect(plan({ now: NOW, entries, state })[0].message).not.toBe(fresh.message);
  });
});
