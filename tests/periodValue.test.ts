import { describe, expect, it } from 'vitest';
import { computePeriodValue } from '../src/utils/periodValue';
import { getValueWindow } from '../src/utils/periods';
import { entry } from './helpers';

const entries = [
  entry('m', '2027-01-05T09:00', 2),
  entry('m', '2027-01-07T09:00', 1),
  entry('m', '2027-01-06T09:00', 2),
];

describe('computePeriodValue', () => {
  it.each(['cumulative', 'timed', 'checklist', 'pomodoro'] as const)('sums %s entries', (type) => {
    expect(computePeriodValue(type, entries)).toBe(5);
  });

  it('averages average entries to one decimal place', () => {
    expect(computePeriodValue('average', entries)).toBe(1.7);
  });

  it('takes the most recent latest entry, whatever order they come in', () => {
    expect(computePeriodValue('latest', entries)).toBe(1);
    expect(computePeriodValue('latest', [...entries].reverse())).toBe(1);
    expect(computePeriodValue('latest', [...entries, entry('m', '2027-01-08T09:00', 0)])).toBe(0);
  });

  it('gives 0 for a summed metric with no entries, and null for an average or latest', () => {
    expect(computePeriodValue('timed', [])).toBe(0);
    expect(computePeriodValue('average', [])).toBeNull();
    expect(computePeriodValue('latest', [])).toBeNull();
  });
});

describe('getValueWindow', () => {
  const now = new Date('2027-07-01T09:00');

  it('runs yearly from 1 January to 1 January, local time', () => {
    expect(getValueWindow({ type: 'cumulative', timeframe: 'yearly' }, now)).toEqual({
      start: new Date('2027-01-01T00:00'),
      end: new Date('2028-01-01T00:00'),
    });
  });

  it('reaches back to the beginning for latest metrics, so their value carries forward', () => {
    const { start, end } = getValueWindow({ type: 'latest', timeframe: 'yearly' }, now);
    expect(start.getTime()).toBe(0);
    expect(end).toEqual(new Date('2028-01-01T00:00'));
  });
});
