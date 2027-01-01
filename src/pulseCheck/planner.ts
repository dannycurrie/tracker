import { LogEntry, Metric } from '../types';
import { rules } from './rules';
import { hasMilestones } from './rules/milestone';
import { NudgeProposal, NudgeState, PlannedNudge, RuleDefinition } from './types';
import { isWhyDay, planWhyNudge, WHY_TIME, WhyInput } from './why';
import { nextWording } from './wordings';

export const NUDGE_TIME = { hours: 17, minutes: 30 };
export const PLAN_DAYS = 7;

export interface PlanInput {
  metrics: Metric[];
  /**
   * For weekly metrics, entries for the current week and at least the six complete weeks before it.
   * For yearly ones, entries for the current year.
   */
  entries: LogEntry[];
  why?: WhyInput;
  state: NudgeState;
  /** Days and weeks are in the device's timezone, like the rest of the app. */
  now: Date;
}

interface Candidate {
  definition: RuleDefinition;
  proposal: Omit<NudgeProposal, 'message'>;
  metricName: string;
}

/** Whether any rule could ever apply to the metric. */
export function canBeNudged(metric: Metric): boolean {
  if (metric.nudges_enabled !== true || metric.status === 'inactive') return false;
  return metric.timeframe === 'weekly' || hasMilestones(metric);
}

/**
 * Plans the nudges for today, unless today's has gone out or its time has passed, and the next six
 * days, each as if nothing more gets logged. Monday's is a why nudge, if there's one to send.
 * Returns pending nudges only, in date order.
 */
export function planNudges({ metrics, entries, why, state, now }: PlanInput): PlannedNudge[] {
  const sent: PlannedNudge[] = state.nudges.filter((n) => new Date(n.sendAt) <= now);
  const eligible = metrics.filter(canBeNudged).sort((a, b) => a.display_order - b.display_order);
  const plan: PlannedNudge[] = [];
  let isNextSlot = true;

  for (const day of openDays(now, sent)) {
    const earlier = [...sent, ...plan];
    const whyAt = atTime(day, WHY_TIME);
    if (why && isWhyDay(day) && whyAt > now) {
      const whyNudge = planWhyNudge(why, metrics, entries, earlier, whyAt);
      if (whyNudge) {
        plan.push(whyNudge);
        isNextSlot = false;
        continue;
      }
    }

    const at = atTime(day, NUDGE_TIME);
    if (at <= now) continue;
    const audible = eligible.filter((m) => !isSilenced(m.id, state, at));
    const candidates = proposeAll(audible, entries, earlier, at, isNextSlot);
    const chosen = choose(candidates, earlier, at);
    if (chosen) plan.push(withWording(chosen, earlier));
    isNextSlot = false;
  }
  return plan;
}

function isSilenced(metricId: string, state: NudgeState, at: Date): boolean {
  const until = state.silences[metricId];
  return until !== undefined && at < new Date(until);
}

/** Today and the next six days, leaving out any that has had its nudge. */
function openDays(now: Date, sent: PlannedNudge[]): Date[] {
  const days = Array.from({ length: PLAN_DAYS }, (_, i) => {
    const day = new Date(now);
    day.setDate(now.getDate() + i);
    return day;
  });
  return days.filter((day) => !sent.some((n) => isSameDay(new Date(n.sendAt), day)));
}

function atTime(day: Date, { hours, minutes }: { hours: number; minutes: number }): Date {
  const at = new Date(day);
  at.setHours(hours, minutes, 0, 0);
  return at;
}

/** Every rule that fires for every metric, best first: by rule priority, then display order. */
function proposeAll(
  metrics: Metric[],
  entries: LogEntry[],
  earlier: PlannedNudge[],
  at: Date,
  isNextSlot: boolean
): Candidate[] {
  return rules.flatMap((definition) =>
    metrics.flatMap((metric) => {
      if (metric.timeframe !== definition.timeframe) return [];
      const facts = definition.evaluate({
        metric,
        entries: entries.filter((e) => e.metric_id === metric.id),
        at,
        isNextSlot,
        earlier: earlier.filter((n) => n.metricId === metric.id),
      });
      if (!facts) return [];
      const proposal: Candidate['proposal'] = {
        metricId: metric.id,
        goalId: metric.goal_id ?? null,
        rule: definition.rule,
        facts,
        actions: definition.actions,
        sendAt: at.toISOString(),
        source: 'rules',
      };
      return [{ definition, proposal, metricName: metric.name }];
    })
  );
}

/** The best candidate, passing over the metric nudged the day before if any other qualifies. */
function choose(candidates: Candidate[], earlier: PlannedNudge[], at: Date): Candidate | null {
  const dayBefore = new Date(at);
  dayBefore.setDate(at.getDate() - 1);
  const previous = earlier.find((n) => isSameDay(new Date(n.sendAt), dayBefore));
  const other = candidates.find((c) => c.proposal.metricId !== previous?.metricId);
  return other ?? candidates[0] ?? null;
}

function withWording(chosen: Candidate, earlier: PlannedNudge[]): PlannedNudge {
  const { definition, proposal, metricName } = chosen;
  const wording = nextWording(
    definition.wordings.length,
    earlier.filter((n) => n.rule === definition.rule)
  );
  return {
    ...proposal,
    message: definition.wordings[wording](metricName, proposal.facts),
    wording,
  };
}

function isSameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}
