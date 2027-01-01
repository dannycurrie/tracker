import { Goal, Metric } from '../types';

export interface GoalSection {
  key: string;
  title: string | null;
  data: Metric[];
}

const byDisplayOrder = (a: { display_order: number }, b: { display_order: number }) =>
  a.display_order - b.display_order;

/**
 * One section per goal that has metrics, then "Other" for the rest. Without any such goal, a single
 * section with no title.
 */
export function groupByGoal(metrics: Metric[], goals: Goal[]): GoalSection[] {
  const sorted = [...metrics].sort(byDisplayOrder);
  const goalIds = new Set(goals.map((g) => g.id));

  const sections: GoalSection[] = [...goals]
    .sort(byDisplayOrder)
    .map((g) => ({ key: g.id, title: g.name, data: sorted.filter((m) => m.goal_id === g.id) }))
    .filter((s) => s.data.length > 0);

  const others = sorted.filter((m) => !m.goal_id || !goalIds.has(m.goal_id));
  if (sections.length === 0) return [{ key: 'other', title: null, data: others }];
  if (others.length > 0) sections.push({ key: 'other', title: 'Other', data: others });
  return sections;
}
