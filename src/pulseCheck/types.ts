import { LogEntry, Metric, MetricTimeframe } from '../types';

export type NudgeRule = 'stalled' | 'nothing_yet' | 'milestone' | 'ahead' | 'why';
export type NudgeAction = 'yes' | 'not_this_week';
export type NudgeFacts = Record<string, number | string>;

export interface NudgeProposal {
  metricId: string | null; // null for why nudges, which are about a goal
  goalId: string | null; // null if the metric has no goal
  rule: NudgeRule;
  facts: NudgeFacts;
  message: string;
  actions: NudgeAction[];
  sendAt: string; // ISO-8601
  source: 'rules' | 'claude';
}

/** A proposal that made it into the plan, and which of its rule's wordings it uses. */
export interface PlannedNudge extends NudgeProposal {
  wording: number;
}

/** A planned nudge that has been scheduled on the device. */
export interface ScheduledNudge extends PlannedNudge {
  id: string; // uuid, also the id of its row in the nudge history
  response?: NudgeAction;
  respondedAt?: string;
  /** Whether the nudge history has this nudge, including its latest response. */
  recorded?: boolean;
}

/** The one reminder the user asked for by answering "yes" to a nudge. */
export interface FollowUp {
  nudgeId: string;
  metricId: string;
  message: string;
  wording: number;
  answeredAt: string;
  sendAt: string;
}

export interface NudgeState {
  /** Every nudge scheduled. One whose sendAt has passed has gone out; the rest are pending. */
  nudges: ScheduledNudge[];
  /** Pending follow-ups, and ones that have gone out. */
  followUps: FollowUp[];
  /** Metric id to when its silence ends. */
  silences: Record<string, string>;
}

export interface RuleContext {
  metric: Metric;
  /** This metric's log entries only. */
  entries: LogEntry[];
  /** When the nudge would go out. */
  at: Date;
  /** Whether `at` is the first nudge time from now. Later ones assume nothing more gets logged. */
  isNextSlot: boolean;
  /** Earlier nudges about this metric: ones that have gone out, and ones planned before `at`. */
  earlier: PlannedNudge[];
}

export interface RuleDefinition {
  rule: NudgeRule;
  /** The rule only looks at metrics with this timeframe. */
  timeframe: MetricTimeframe;
  actions: NudgeAction[];
  /** At least four, built around the metric's stored name. */
  wordings: ((metricName: string, facts: NudgeFacts) => string)[];
  /** The facts behind the nudge if the rule fires, otherwise null. */
  evaluate: (context: RuleContext) => NudgeFacts | null;
}
