import { Metric } from '../../types';
import { getPeriodWindow } from '../../utils/periods';
import { computePeriodValue } from '../../utils/periodValue';
import { isSummed } from '../summed';
import { NudgeFacts, RuleDefinition } from '../types';

const STEP = 10;
const LAST_MARK = 100;
/** Makes up for totals such as 0.1 added eight times, which comes to just under 0.8. */
const ROUNDING = 1e-9;

/** Whether the metric is one that can pass milestones. */
export function hasMilestones(metric: Metric): boolean {
  return metric.timeframe === 'yearly' && isSummed(metric.type) && (metric.target ?? 0) > 0;
}

/** Messages show on the lock screen, so they give the percentage and never an amount. */
function wording(partWay: (name: string, percent: string) => string, reached: typeof partWay) {
  return (name: string, { percent }: NudgeFacts) =>
    (percent === LAST_MARK ? reached : partWay)(name, `${percent}%`);
}

export const milestone: RuleDefinition = {
  rule: 'milestone',
  timeframe: 'yearly',
  actions: [],
  // Names can be plural or uncountable, so no wording makes the name the subject of a verb.
  wordings: [
    wording(
      (name, percent) =>
        `You’ve reached ${percent} of this year’s target for ${name}. Nicely done.`,
      (name, percent) => `That’s ${percent} of this year’s target for ${name}. You got there.`
    ),
    wording(
      (name, percent) =>
        `A milestone for ${name}: you’ve reached the ${percent} mark for the year.`,
      (name, percent) =>
        `${name}: ${percent} of the year’s target reached. That’s a real achievement.`
    ),
    wording(
      (name, percent) => `${name}: ${percent} of the year’s target reached. Good going.`,
      (name, percent) =>
        `You set a target for ${name} this year, and you’ve reached ${percent} of it. Well done.`
    ),
    wording(
      (name, percent) => `Your total for ${name} has reached ${percent} of this year’s target.`,
      (name, percent) =>
        `You’ve made it to ${percent} of this year’s target for ${name}. Take a moment to enjoy it.`
    ),
  ],
  // Unlike Ahead, it's planned for any day, so one that loses a day waits for the next free one.
  evaluate: ({ metric, entries, at, earlier }) => {
    const target = metric.target ?? 0;
    if (!hasMilestones(metric)) return null;

    const { start, end } = getPeriodWindow('yearly', at);
    const isThisYear = (iso: string) => new Date(iso) >= start && new Date(iso) < end;

    const thisYear = entries.filter((e) => isThisYear(e.logged_at));
    const total = computePeriodValue(metric.type, thisYear) ?? 0;
    const marksPassed = Math.floor((total / target) * (100 / STEP) + ROUNDING);
    const percent = Math.min(marksPassed * STEP, LAST_MARK);

    const sent = earlier
      .filter((n) => n.rule === 'milestone' && isThisYear(n.sendAt))
      .map((n) => Number(n.facts.percent));
    return percent > Math.max(0, ...sent) ? { percent, total, target } : null;
  },
};
