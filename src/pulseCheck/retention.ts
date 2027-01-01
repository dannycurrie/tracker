import { NudgeState, ScheduledNudge } from './types';

const DAY_MS = 86_400_000;
const KEEP_DAYS = 60;
/** Over a year, so that no milestone is sent twice in the same one. */
const KEEP_MILESTONE_DAYS = 400;

/** Drops nudges and follow-ups too old to affect future plans. */
export function withoutExpired(state: NudgeState, now: Date): NudgeState {
  const isWithin = (days: number, item: { sendAt: string }) =>
    new Date(item.sendAt).getTime() >= now.getTime() - days * DAY_MS;
  const keepDays = (n: ScheduledNudge) =>
    n.rule === 'milestone' ? KEEP_MILESTONE_DAYS : KEEP_DAYS;
  return {
    ...state,
    nudges: state.nudges.filter((n) => isWithin(keepDays(n), n)),
    followUps: state.followUps.filter((f) => isWithin(KEEP_DAYS, f)),
  };
}
