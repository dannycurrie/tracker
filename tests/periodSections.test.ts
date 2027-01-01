import { describe, expect, it } from 'vitest';
import { groupByPeriod } from '../src/utils/periodSections';
import { Metric } from '../src/types';
import { metric } from './helpers';

function summarise(metrics: Metric[]) {
  return groupByPeriod(metrics).map((s) => [s.title, s.metrics.map((m) => m.id)]);
}

describe('groupByPeriod', () => {
  it('goes from week to month to year, each in display order', () => {
    const metrics = [
      metric({ id: 'y', timeframe: 'yearly', display_order: 0 }),
      metric({ id: 'w2', timeframe: 'weekly', display_order: 3 }),
      metric({ id: 'm', timeframe: 'monthly', display_order: 1 }),
      metric({ id: 'w1', timeframe: 'weekly', display_order: 2 }),
    ];
    expect(summarise(metrics)).toEqual([
      ['This week', ['w1', 'w2']],
      ['This month', ['m']],
      ['This year', ['y']],
    ]);
  });

  it('leaves out periods without metrics', () => {
    expect(summarise([metric({ id: 'y', timeframe: 'yearly' })])).toEqual([['This year', ['y']]]);
    expect(summarise([])).toEqual([]);
  });
});
