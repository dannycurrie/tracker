import type { Goal, Metric, WhyMessage, WhyMessageKind } from '../../../src/types';
import { canShowProgress } from '../../../src/utils/recentProgress';
import { findProblem } from './rules';

/** How many unused messages each goal should have. */
const PER_KIND = 2;

export type WhyGoal = Pick<Goal, 'id' | 'name' | 'why'>;
export type WhyMetric = Pick<Metric, 'id' | 'name' | 'type' | 'timeframe' | 'status' | 'unit'> & { goal_id: string };
export type NewWhyMessage = Pick<WhyMessage, 'goal_id' | 'why' | 'kind' | 'metric_id' | 'message'>;

export interface WhyStore {
  /** The year's goals, in `display_order`. */
  listGoals(year: number): Promise<WhyGoal[]>;
  listMetrics(goalIds: string[]): Promise<WhyMetric[]>;
  listMessages(goalIds: string[]): Promise<WhyMessage[]>;
  addMessages(messages: NewWhyMessage[]): Promise<void>;
  removeMessages(ids: string[]): Promise<void>;
}

/** What Claude is asked for, and everything it's told, for one goal. */
export interface WhyRequest {
  goal: string;
  why: string;
  /** Names of the metrics a recent progress message can be about. */
  metrics: string[];
  earlierMessages: string[];
  anyTime: number;
  recentProgress: number;
}

export interface WhyDraft {
  /** Position in the list of requests, from 0. */
  request: number;
  kind: WhyMessageKind;
  metric: string | null;
  message: string;
}

export type WriteMessages = (requests: WhyRequest[]) => Promise<WhyDraft[]>;

export interface WhyJobResult {
  added: number;
  removed: number;
  /** Why drafts were thrown away. Never includes their text. */
  rejected: string[];
}

interface Job {
  goalId: string;
  metrics: WhyMetric[];
  request: WhyRequest;
}

/** Tops up each goal's unused messages, and replaces those that no longer fit it. */
export async function topUpWhyMessages(store: WhyStore, write: WriteMessages, year: number): Promise<WhyJobResult> {
  const goals = await store.listGoals(year);
  const goalIds = goals.map((g) => g.id);
  const [metrics, messages] = await Promise.all([store.listMetrics(goalIds), store.listMessages(goalIds)]);
  const progressMetrics = metrics.filter(canShowProgress);

  const isUsable = (m: WhyMessage) =>
    m.why === goals.find((g) => g.id === m.goal_id)?.why &&
    (m.metric_id === null || progressMetrics.some((p) => p.id === m.metric_id && p.goal_id === m.goal_id));
  const unused = messages.filter((m) => m.sent_at === null);
  const usable = unused.filter(isUsable);

  const jobs = goals.flatMap((goal) => planJob(goal, progressMetrics, messages, usable));
  const drafts = jobs.length > 0 ? await write(jobs.map((j) => j.request)) : [];
  const { accepted, rejected } = checkDrafts(drafts, jobs, messages);

  // Added first, so that a failure never leaves a goal with less than it had.
  if (accepted.length > 0) await store.addMessages(accepted);
  const outdated = unused.filter((m) => !isUsable(m)).map((m) => m.id);
  if (outdated.length > 0) await store.removeMessages(outdated);
  return { added: accepted.length, removed: outdated.length, rejected };
}

function planJob(goal: WhyGoal, allMetrics: WhyMetric[], messages: WhyMessage[], usable: WhyMessage[]): Job[] {
  if (!goal.why?.trim()) return [];

  const metrics = allMetrics.filter((m) => m.goal_id === goal.id);
  const count = (kind: WhyMessageKind) => usable.filter((m) => m.goal_id === goal.id && m.kind === kind).length;
  const progressStock = metrics.length > 0 ? PER_KIND : 0;
  const recentProgress = Math.max(0, progressStock - count('recent_progress'));
  const anyTime = Math.max(0, PER_KIND * 2 - progressStock - count('any_time'));
  if (recentProgress + anyTime === 0) return [];

  return [
    {
      goalId: goal.id,
      metrics,
      request: {
        goal: goal.name,
        why: goal.why,
        metrics: metrics.map((m) => m.name),
        earlierMessages: messages.filter((m) => m.goal_id === goal.id).map((m) => m.message),
        anyTime,
        recentProgress,
      },
    },
  ];
}

function checkDrafts(
  drafts: WhyDraft[],
  jobs: Job[],
  existing: WhyMessage[]
): { accepted: NewWhyMessage[]; rejected: string[] } {
  const accepted: NewWhyMessage[] = [];
  const rejected: string[] = [];
  const seen = new Set(existing.map((m) => normalise(m.message)));

  for (const draft of drafts) {
    const job = jobs[draft.request];
    const problem = job ? findDraftProblem(draft, job, accepted, seen) : 'unknown goal';
    if (problem) {
      rejected.push(problem);
      continue;
    }
    const metric = draft.kind === 'recent_progress' ? job.metrics.find((m) => m.name === draft.metric) : undefined;
    seen.add(normalise(draft.message));
    accepted.push({
      goal_id: job.goalId,
      why: job.request.why,
      kind: draft.kind,
      metric_id: metric?.id ?? null,
      message: draft.message.trim(),
    });
  }
  return { accepted, rejected };
}

function findDraftProblem(draft: WhyDraft, job: Job, accepted: NewWhyMessage[], seen: Set<string>): string | null {
  const { request } = job;
  const wanted = draft.kind === 'any_time' ? request.anyTime : request.recentProgress;
  const have = accepted.filter((m) => m.goal_id === job.goalId && m.kind === draft.kind).length;
  if (have >= wanted) return 'more than asked for';
  if (draft.kind === 'recent_progress' && !request.metrics.includes(draft.metric ?? '')) return 'unknown metric';
  if (seen.has(normalise(draft.message))) return 'repeats an earlier message';
  return findProblem(draft, request);
}

function normalise(message: string): string {
  return message.toLowerCase().replace(/[^a-z{}]+/g, ' ').trim();
}
