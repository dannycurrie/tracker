import { LogEntry, Metric } from '../types';

export type NudgeRule = 'stalled' | 'nothing_yet' | 'milestone' | 'ahead' | 'why';
export type NudgeAction = 'yes' | 'not_this_week';
export type NudgeFacts = Record<string, number | string>;

export interface NudgeProposal {
  metricId: string | null; // null for why nudges (phase 5)
  goalId: string | null; // null until goals exist (phase 3)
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
  /** Nudges about this metric that have already gone out. */
  sent: PlannedNudge[];
}

export interface RuleDefinition {
  rule: NudgeRule;
  actions: NudgeAction[];
  /** At least four, built around the metric's stored name. */
  wordings: ((metricName: string) => string)[];
  /** The facts behind the nudge if the rule fires, otherwise null. */
  evaluate: (context: RuleContext) => NudgeFacts | null;
}
