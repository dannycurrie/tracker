import { MetricType } from '../../types';
import { RuleDefinition } from '../types';
import { weekTotal, weekWindow } from '../weeks';

const SUMMED_TYPES: MetricType[] = ['cumulative', 'timed', 'pomodoro'];
/** The complete weeks before the last two, counted back from the week of the nudge. */
const USUAL_WEEKS = [3, 4, 5, 6];
const WEEKS_NEEDED = 6;

export const stalled: RuleDefinition = {
  rule: 'stalled',
  actions: ['yes', 'not_this_week'],
  wordings: [
    (name) => `The last two weeks have been low for ${name}. Can you make time tomorrow?`,
    (name) =>
      `${name}: under half your usual for two weeks running. Could you fit some in tomorrow?`,
    (name) =>
      `You’ve logged much less than usual for ${name} these past two weeks. Is tomorrow a good day to pick it back up?`,
    (name) => `Two quiet weeks in a row for ${name}. How about tomorrow?`,
  ],
  evaluate: ({ metric, entries, at }) => {
    if (!SUMMED_TYPES.includes(metric.type)) return null;
    if (new Date(metric.created_at) > weekWindow(at, WEEKS_NEEDED).start) return null;

    const total = (weeksBack: number) => weekTotal(metric, entries, at, weeksBack);
    const usual = USUAL_WEEKS.reduce((sum, week) => sum + total(week), 0) / USUAL_WEEKS.length;
    if (usual <= 0) return null;

    const lastWeek = total(1);
    const weekBeforeLast = total(2);
    const isWeak = (value: number) => value < usual / 2;
    // Already recovering, so there's nothing to ask about.
    if (!isWeak(total(0))) return null;
    return isWeak(lastWeek) && isWeak(weekBeforeLast) ? { lastWeek, weekBeforeLast, usual } : null;
  },
};
