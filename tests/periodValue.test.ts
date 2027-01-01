import { describe, expect, it } from 'vitest';
import { computePeriodValue } from '../src/utils/periodValue';

const entries = [{ value: 1 }, { value: 2 }, { value: 2 }];

describe('computePeriodValue', () => {
  it.each(['cumulative', 'timed', 'checklist', 'pomodoro'] as const)('sums %s entries', (type) => {
    expect(computePeriodValue(type, entries)).toBe(5);
  });

  it('averages average entries to one decimal place', () => {
    expect(computePeriodValue('average', entries)).toBe(1.7);
  });

  it('gives 0 for a summed metric with no entries, and null for an average', () => {
    expect(computePeriodValue('timed', [])).toBe(0);
    expect(computePeriodValue('average', [])).toBeNull();
  });
});
