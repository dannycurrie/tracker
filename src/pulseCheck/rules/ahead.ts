import { isSummed } from '../summed';
import { RuleDefinition } from '../types';
import { weekTotal, weekWindow } from '../weeks';

export const ahead: RuleDefinition = {
  rule: 'ahead',
  timeframe: 'weekly',
  actions: [],
  // Names can be plural or uncountable, so no wording makes the name the subject of a verb.
  wordings: [
    (name) => `You’ve already passed last week’s total for ${name}. Nicely done.`,
    (name) => `A good week for ${name}: you’re already ahead of last week.`,
    (name) => `This week’s total for ${name} is already higher than last week’s. Good going.`,
    (name) => `You’re ahead of last week on ${name}. That’s worth noticing.`,
  ],
  evaluate: ({ metric, entries, at, isNextSlot, earlier }) => {
    // It depends on new logging, so it isn't planned any further ahead than the next nudge time.
    if (!isNextSlot || !isSummed(metric.type)) return null;

    const { start, end } = weekWindow(at);
    const sentThisWeek = earlier.some((n) => {
      const sentAt = new Date(n.sendAt);
      return n.rule === 'ahead' && sentAt >= start && sentAt < end;
    });
    if (sentThisWeek) return null;

    const thisWeek = weekTotal(metric, entries, at);
    const lastWeek = weekTotal(metric, entries, at, 1);
    return lastWeek > 0 && thisWeek > lastWeek ? { thisWeek, lastWeek } : null;
  },
};
