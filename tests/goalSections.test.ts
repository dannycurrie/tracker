import { describe, expect, it } from 'vitest';
import { groupByGoal } from '../src/utils/goalSections';
import { Goal, Metric } from '../src/types';
import { metric } from './helpers';

function goal(id: string, displayOrder: number): Goal {
  return { id, name: `Goal ${id}`, year: 2027, display_order: displayOrder, why: null };
}

function summarise(metrics: Metric[], goals: Goal[]) {
  return groupByGoal(metrics, goals).map((s) => [s.title, s.data.map((m) => m.id)]);
}

describe('groupByGoal', () => {
  it('orders goals and their metrics by display order, with the rest last', () => {
    const metrics = [
      metric({ id: 'm3', display_order: 3, goal_id: 'a' }),
      metric({ id: 'm0', display_order: 0, goal_id: null }),
      metric({ id: 'm1', display_order: 1, goal_id: 'a' }),
      metric({ id: 'm2', display_order: 2, goal_id: 'b' }),
    ];
    expect(summarise(metrics, [goal('a', 1), goal('b', 0)])).toEqual([
      ['Goal b', ['m2']],
      ['Goal a', ['m1', 'm3']],
      ['Other', ['m0']],
    ]);
  });

  it('omits goals without metrics, and "Other" when every metric has a goal', () => {
    const metrics = [metric({ id: 'm1', goal_id: 'a' })];
    expect(summarise(metrics, [goal('a', 0), goal('b', 1)])).toEqual([['Goal a', ['m1']]]);
  });

  it('puts metrics with an unknown or missing goal under "Other"', () => {
    const metrics = [
      metric({ id: 'm1', display_order: 0, goal_id: 'gone' }),
      metric({ id: 'm2', display_order: 1 }),
      metric({ id: 'm3', display_order: 2, goal_id: 'a' }),
    ];
    expect(summarise(metrics, [goal('a', 0)])).toEqual([
      ['Goal a', ['m3']],
      ['Other', ['m1', 'm2']],
    ]);
  });

  it('has one section without a title when no metric belongs to a known goal', () => {
    const metrics = [
      metric({ id: 'm2', display_order: 2, goal_id: 'gone' }),
      metric({ id: 'm1', display_order: 1 }),
    ];
    expect(summarise(metrics, [])).toEqual([[null, ['m1', 'm2']]]);
    expect(summarise(metrics, [goal('a', 0)])).toEqual([[null, ['m1', 'm2']]]);
  });
});
