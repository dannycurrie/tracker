import { describe, expect, it } from 'vitest';
import { Metric } from '../src/types';
import { getPlanGoals } from '../src/utils/planGoals';
import { getProgress } from '../src/utils/progress';
import { metric } from './helpers';

const jars = (overrides: Partial<Metric> = {}) =>
  metric({ type: 'cumulative', timeframe: 'yearly', target: 365, ...overrides });
const score = (overrides: Partial<Metric> = {}) =>
  metric({ type: 'latest', timeframe: 'yearly', target: 90, unit: '%', ...overrides });

describe('progress against a target', () => {
  it('compares a weekly value with its target, without a marker', () => {
    expect(getProgress(metric({ target: 120 }), 30)).toEqual({
      text: '30 of 120 min',
      filled: 0.25,
      marker: null,
      note: null,
    });
  });

  it('stops the bar at full but not the figures', () => {
    const { text, filled } = getProgress(metric({ target: 120 }), 150);
    expect([text, filled]).toEqual(['150 of 120 min', 1]);
  });

  it('shows only the value without a usable target', () => {
    for (const target of [undefined, null, 0]) {
      const expected = { text: '30 min', filled: null, marker: null, note: null };
      expect(getProgress(metric({ target }), 30)).toEqual(expected);
    }
  });

  it.each([
    ['£', '£1,250 of £2,000'],
    ['%', '1,250% of 2,000%'],
    ['km', '1,250 of 2,000 km'],
    [null, '1,250 of 2,000'],
  ])('writes the unit %s', (unit, text) => {
    expect(getProgress(jars({ target: 2000, unit }), 1250).text).toBe(text);
  });

  it('never calls a value that is missing behind', () => {
    const progress = getProgress(jars(), null, new Date('2027-07-01T12:00'));
    expect(progress).toMatchObject({ text: '— of 365', filled: 0, note: null });
  });
});

describe('pace for yearly totals', () => {
  const at = (date: string, value: number, overrides: Partial<Metric> = {}) =>
    getProgress(jars(overrides), value, new Date(date));

  it('expects nothing on 1 January', () => {
    expect(at('2027-01-01T23:00', 0)).toMatchObject({ marker: 0, note: null });
  });

  it('moves one day at a time, including after the clocks change', () => {
    expect(at('2027-01-11T00:30', 0).marker).toBeCloseTo(10 / 365, 10);
    expect(at('2027-07-01T23:59', 0).marker).toBeCloseTo(181 / 365, 10);
    expect(at('2027-12-31T12:00', 0).marker).toBeCloseTo(364 / 365, 10);
  });

  it('says what is due only when below pace', () => {
    expect(at('2027-01-11T12:00', 9).note).toBe('Behind pace: 10 due by now');
    expect(at('2027-01-11T12:00', 10).note).toBeNull();
    expect(at('2027-07-01T12:00', 0, { target: 3650, unit: '£' }).note).toBe(
      'Behind pace: £1,810 due by now'
    );
  });

  it('waits for the first whole one to be due', () => {
    expect(at('2027-03-31T12:00', 0, { target: 4 }).note).toBeNull();
    expect(at('2027-04-03T12:00', 0, { target: 4 }).note).toBe('Behind pace: 1 due by now');
  });

  it('moves evenly between quarter-end targets', () => {
    const quarters = { target: 100, quarter_targets: [10, 30, 60] };
    expect(at('2027-02-15T12:00', 0, quarters).marker).toBeCloseTo(0.05, 10); // 45 of 90 days
    expect(at('2027-04-01T12:00', 0, quarters).marker).toBeCloseTo(0.1, 10);
    expect(at('2027-08-16T12:00', 0, quarters).marker).toBeCloseTo(0.45, 10); // 46 of 92 days
    expect(at('2027-10-01T12:00', 0, quarters).marker).toBeCloseTo(0.6, 10);
  });

  it('keeps an even pace if there are not three quarter-end targets', () => {
    const marker = at('2027-07-01T12:00', 0, { quarter_targets: [10, 30] }).marker;
    expect(marker).toBeCloseTo(181 / 365, 10);
  });
});

describe('the next target for latest numbers', () => {
  const quarter_targets = [45, 60, 75];

  it('marks the next quarter-end target, and names it while below it', () => {
    const inMay = new Date('2027-05-10T12:00');
    expect(getProgress(score({ quarter_targets }), 54, inMay)).toEqual({
      text: '54% of 90%',
      filled: 0.6,
      marker: 60 / 90,
      note: 'Next: 60% by the end of June',
    });
    expect(getProgress(score({ quarter_targets }), 60, inMay).note).toBeNull();
  });

  it('has no marker in the last quarter or without quarter-end targets', () => {
    const none = { marker: null, note: null };
    const inNovember = new Date('2027-11-10T12:00');
    expect(getProgress(score({ quarter_targets }), 50, inNovember)).toMatchObject(none);
    expect(getProgress(score(), 50, new Date('2027-05-10T12:00'))).toMatchObject(none);
  });
});

describe('getPlanGoals', () => {
  it("lists the year's goals and their metrics in display order, including goals without any", () => {
    const goal = (id: string, display_order: number, year = 2027) => ({
      id, name: id, year, display_order, why: null,
    });
    const metrics = [
      metric({ id: 'm2', goal_id: 'a', display_order: 2 }),
      metric({ id: 'm1', goal_id: 'a', display_order: 1 }),
      metric({ id: 'm0', goal_id: null }),
    ];
    const plan = getPlanGoals([goal('a', 1), goal('old', 0, 2026), goal('b', 0)], metrics, 2027);
    expect(plan.map((p) => [p.goal.id, p.metrics.map((m) => m.id)])).toEqual([
      ['b', []],
      ['a', ['m1', 'm2']],
    ]);
  });
});
