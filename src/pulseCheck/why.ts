import { Goal, LogEntry, Metric, WhyMessage } from '../types';
import { canShowProgress, describeAmount } from '../utils/recentProgress';
import { PlannedNudge } from './types';
import { weekTotal } from './weeks';

export const WHY_TIME = { hours: 8, minutes: 0 };
const MONDAY = 1;

export interface WhyInput {
  goals: Goal[];
  messages: WhyMessage[];
}

/** Whether the day's nudge is a why nudge, if there's a message to send. */
export function isWhyDay(day: Date): boolean {
  return day.getDay() === MONDAY;
}

/** The messages that could still be sent, leaving out any written for an earlier reason. */
export function sendableMessages({ goals, messages }: WhyInput): WhyMessage[] {
  return messages.filter((message) => {
    const goal = goals.find((g) => g.id === message.goal_id);
    return goal?.nudges_enabled === true && message.sent_at === null && message.why === goal.why;
  });
}

/**
 * The why nudge to send at `at`, for the goal that has waited longest and has a suitable message.
 * One about last week's progress comes first, if there was any.
 */
export function planWhyNudge(
  why: WhyInput,
  metrics: Metric[],
  entries: LogEntry[],
  earlier: PlannedNudge[],
  at: Date
): PlannedNudge | null {
  const sent = earlier.filter((n) => n.rule === 'why');
  const sentIds = new Set(sent.map((n) => n.facts.whyMessageId));
  const unused = sendableMessages(why)
    .filter((m) => !sentIds.has(m.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));

  const lastSent = (goal: Goal) =>
    Math.max(
      0,
      ...why.messages
        .filter((m) => m.goal_id === goal.id && m.sent_at !== null)
        .map((m) => Date.parse(m.sent_at!)),
      ...sent.filter((n) => n.goalId === goal.id).map((n) => Date.parse(n.sendAt))
    );
  const goals = why.goals
    .filter((g) => g.year === at.getFullYear())
    .sort((a, b) => lastSent(a) - lastSent(b) || a.display_order - b.display_order);

  for (const goal of goals) {
    const nudge = planForGoal(
      unused.filter((m) => m.goal_id === goal.id),
      metrics.filter((m) => m.goal_id === goal.id),
      entries,
      at
    );
    if (nudge) return nudge;
  }
  return null;
}

function planForGoal(
  messages: WhyMessage[],
  metrics: Metric[],
  entries: LogEntry[],
  at: Date
): PlannedNudge | null {
  for (const message of messages.filter((m) => m.kind === 'recent_progress')) {
    const metric = metrics.find((m) => m.id === message.metric_id);
    if (!metric || !canShowProgress(metric)) continue;
    const own = entries.filter((e) => e.metric_id === metric.id);
    const lastWeek = weekTotal(metric, own, at, 1);
    if (lastWeek <= 0) continue;
    const text = message.message.replace('{amount}', describeAmount(metric, lastWeek));
    return toNudge(message, text, { lastWeek }, at);
  }
  const anyTime = messages.find((m) => m.kind === 'any_time');
  return anyTime ? toNudge(anyTime, anyTime.message, {}, at) : null;
}

function toNudge(
  { id, goal_id }: WhyMessage,
  message: string,
  facts: PlannedNudge['facts'],
  at: Date
): PlannedNudge {
  return {
    metricId: null,
    goalId: goal_id,
    rule: 'why',
    facts: { whyMessageId: id, ...facts },
    message,
    actions: [],
    sendAt: at.toISOString(),
    source: 'claude',
    wording: 0,
  };
}
