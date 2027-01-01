import { FollowUp, NudgeAction, NudgeRule, NudgeState } from './types';
import { weekWindow } from './weeks';
import { nextWording } from './wordings';

export const FOLLOW_UP_TIME = { hours: 21, minutes: 0 };

const FOLLOW_UP_WORDINGS: ((metricName: string) => string)[] = [
  (name) => `Did you get to ${name}? Log it if so.`,
  (name) => `Checking back on ${name}. How did it go?`,
  (name) => `You planned some time for ${name}. Is there anything to log?`,
  (name) => `${name}: done, or still time for a little?`,
];

export interface NudgeAnswer {
  nudgeId: string;
  metricId: string;
  metricName: string;
  rule: NudgeRule;
  action: NudgeAction;
}

/** Whether "yes" to this rule's nudges means tomorrow rather than tonight. */
export function promisesTomorrow(rule: NudgeRule): boolean {
  return rule === 'stalled';
}

/**
 * Records the user's answer to a nudge. "Yes" adds a follow-up, unless tonight's time for it has
 * passed. "Not this week" silences the metric until Monday.
 */
export function applyAnswer(
  state: NudgeState,
  answer: NudgeAnswer,
  now: Date
): { state: NudgeState; followUp: FollowUp | null } {
  const { nudgeId, metricId, action } = answer;
  const answered: NudgeState = {
    ...withoutPendingFollowUps(state, metricId, now),
    nudges: state.nudges.map((n) =>
      n.id === nudgeId
        ? { ...n, response: action, respondedAt: now.toISOString(), recorded: false }
        : n
    ),
  };

  if (action === 'not_this_week') {
    const until = weekWindow(now).end.toISOString();
    return {
      state: { ...answered, silences: { ...state.silences, [metricId]: until } },
      followUp: null,
    };
  }

  const followUp = planFollowUp(answered, answer, now);
  if (!followUp) return { state: answered, followUp: null };
  return { state: { ...answered, followUps: [...answered.followUps, followUp] }, followUp };
}

/** Logging against a metric cancels its pending follow-up. */
export function applyEntryLogged(
  state: NudgeState,
  entry: { metricId: string; loggedAt: string },
  now: Date
): NudgeState {
  // Health sync re-sends entries from before the answer, which don't count.
  const cancels = (f: FollowUp) =>
    f.metricId === entry.metricId &&
    new Date(f.sendAt) > now &&
    new Date(entry.loggedAt) >= new Date(f.answeredAt);
  return { ...state, followUps: state.followUps.filter((f) => !cancels(f)) };
}

function planFollowUp(state: NudgeState, answer: NudgeAnswer, now: Date): FollowUp | null {
  const sendAt = new Date(now);
  if (promisesTomorrow(answer.rule)) sendAt.setDate(now.getDate() + 1);
  sendAt.setHours(FOLLOW_UP_TIME.hours, FOLLOW_UP_TIME.minutes, 0, 0);
  if (sendAt <= now) return null;

  const wording = nextWording(FOLLOW_UP_WORDINGS.length, state.followUps);
  return {
    nudgeId: answer.nudgeId,
    metricId: answer.metricId,
    message: FOLLOW_UP_WORDINGS[wording](answer.metricName),
    wording,
    answeredAt: now.toISOString(),
    sendAt: sendAt.toISOString(),
  };
}

function withoutPendingFollowUps(state: NudgeState, metricId: string, now: Date): NudgeState {
  return {
    ...state,
    followUps: state.followUps.filter((f) => f.metricId !== metricId || new Date(f.sendAt) <= now),
  };
}
