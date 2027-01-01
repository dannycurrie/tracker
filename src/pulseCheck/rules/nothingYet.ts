import { RuleDefinition } from '../types';
import { entriesInWeek } from '../weeks';

const WEDNESDAY = 3;

export const nothingYet: RuleDefinition = {
  rule: 'nothing_yet',
  timeframe: 'weekly',
  actions: ['yes', 'not_this_week'],
  wordings: [
    (name) => `Nothing logged for ${name} yet this week. Can you make time tonight?`,
    (name) => `${name} is still at zero this week. Could you fit some in tonight?`,
    (name) => `You haven’t logged ${name} this week. Is tonight a good time?`,
    (name) => `There’s still time for ${name} this week. How about tonight?`,
  ],
  evaluate: ({ entries, at }) => {
    const day = at.getDay() || 7; // Monday = 1 … Sunday = 7
    if (day < WEDNESDAY) return null;
    return entriesInWeek(entries, at).length === 0 ? { thisWeek: 0 } : null;
  },
};
