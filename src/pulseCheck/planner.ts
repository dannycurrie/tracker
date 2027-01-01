import { LogEntry, Metric } from '../types';
import { rules } from './rules';
import { hasMilestones } from './rules/milestone';
import { NudgeProposal, NudgeState, PlannedNudge, RuleDefinition } from './types';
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
 * days, each as if nothing more gets logged. Returns pending nudges only, in date order.
 */
export function planNudges({ metrics, entries, state, now }: PlanInput): PlannedNudge[] {
  const sent: PlannedNudge[] = state.nudges.filter((n) => new Date(n.sendAt) <= now);
  const eligible = metrics.filter(canBeNudged).sort((a, b) => a.display_order - b.display_order);
  const slots = upcomingSlots(now, sent);
  const plan: PlannedNudge[] = [];

  for (const at of slots) {
    const audible = eligible.filter((m) => !isSilenced(m.id, state, at));
    const earlier = [...sent, ...plan];
    const candidates = proposeAll(audible, entries, earlier, at, at === slots[0]);
    const chosen = choose(candidates, earlier, at);
    if (chosen) plan.push(withWording(chosen, earlier));
  }
  return plan;
}

function isSilenced(metricId: string, state: NudgeState, at: Date): boolean {
  const until = state.silences[metricId];
  return until !== undefined && at < new Date(until);
}

function upcomingSlots(now: Date, sent: PlannedNudge[]): Date[] {
  const slots: Date[] = [];
  for (let day = 0; day < PLAN_DAYS; day++) {
    const at = new Date(now);
    at.setDate(now.getDate() + day);
    at.setHours(NUDGE_TIME.hours, NUDGE_TIME.minutes, 0, 0);
    const alreadySent = sent.some((n) => isSameDay(new Date(n.sendAt), at));
    if (at > now && !alreadySent) slots.push(at);
  }
  return slots;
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
