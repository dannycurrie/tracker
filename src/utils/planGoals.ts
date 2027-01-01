import { Goal, Metric } from '../types';

export interface PlanGoal {
  goal: Goal;
  metrics: Metric[];
}

const byDisplayOrder = (a: { display_order: number }, b: { display_order: number }) =>
  a.display_order - b.display_order;

/** The year's goals with their metrics, each in display order. */
export function getPlanGoals(goals: Goal[], metrics: Metric[], year: number): PlanGoal[] {
  const sorted = [...metrics].sort(byDisplayOrder);
  return goals
    .filter((goal) => goal.year === year)
    .sort(byDisplayOrder)
    .map((goal) => ({ goal, metrics: sorted.filter((m) => m.goal_id === goal.id) }));
}
