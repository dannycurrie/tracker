import * as Crypto from 'expo-crypto';
import { isLocalMode } from '../config/mode';
import { applyAnswer, applyEntryLogged, NudgeAnswer } from '../pulseCheck/answers';
import { markRecorded, unrecordedRows } from '../pulseCheck/history';
import { canBeNudged, planNudges } from '../pulseCheck/planner';
import { withoutExpired } from '../pulseCheck/retention';
import { loadNudgeState, saveNudgeState } from '../pulseCheck/state';
import { FollowUp, NudgeState } from '../pulseCheck/types';
import { weekWindow } from '../pulseCheck/weeks';
import { sendableMessages, WhyInput } from '../pulseCheck/why';
import { useOfflineQueue } from '../store/offlineQueue';
import { LogEntry, Metric, MetricType } from '../types';
import { getPeriodWindow, PeriodWindow } from '../utils/periods';
import { EntryChange } from './entryEvents';
import { fetchGoals } from './goals';
import { fetchPeriodLogEntries } from './logEntries';
import { logger } from './logger';
import { fetchUserMetrics } from './metrics';
import { ensureNotificationPermission } from './notificationPermission';
import { upsertNudge } from './nudgeHistory';
import { offlineCache } from './offlineCache';
import {
  cancelFollowUp,
  replacePulseCheckNotifications,
  scheduleFollowUp,
} from './pulseCheckNotifications';
import { fetchWhyMessages, markWhyMessageSent } from './whyMessages';

const DEBOUNCE_MS = 300;
const COMPLETE_WEEKS_NEEDED = 6;

let debounce: ReturnType<typeof setTimeout> | null = null;
let latestRun = 0;
let stateQueue: Promise<void> = Promise.resolve();
let historyQueue: Promise<void> = Promise.resolve();

/**
 * Runs tasks that read and write the nudge state one at a time. Keep network
 * requests out of them, so a slow connection never holds up an answer.
 */
function withState(task: () => Promise<void> | void): Promise<void> {
  stateQueue = stateQueue
    .then(task)
    .catch((error) => logger.error('Pulse check state update failed', error));
  return stateQueue;
}

/** Recalculates the pending nudges shortly, combining requests that arrive close together. */
export function requestRecalculation(): void {
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => {
    debounce = null;
    recalculate()
      .catch((error) => logger.error('Pulse check recalculation failed', error))
      .then(recordHistory);
  }, DEBOUNCE_MS);
}

/** Applies the user's answer to a nudge. */
export function answerNudge(answer: NudgeAnswer, metricType: MetricType): Promise<void> {
  return withState(async () => {
    const { state, followUp } = applyAnswer(loadNudgeState(), answer, new Date());
    saveNudgeState(state);
    // Not left to the recalculation, in case the app is closed before it finishes.
    if (followUp) {
      const { metricId: id, metricName: name } = answer;
      await scheduleFollowUp(followUp, { id, name, type: metricType });
    }
  }).then(requestRecalculation);
}

/** Updates the pulse check after log entries change. */
export function handleEntryChange(change: EntryChange): void {
  if (change.type === 'logged') {
    withState(async () => {
      const before = loadNudgeState();
      const after = applyEntryLogged(before, change, new Date());
      saveNudgeState(after);
      const cancelled = before.followUps.filter((f) => !after.followUps.includes(f));
      await Promise.all(cancelled.map(cancelFollowUp));
    });
  }
  requestRecalculation();
}

async function recalculate(): Promise<void> {
  const run = ++latestRun;
  const [metrics, why] = await Promise.all([fetchMetrics(), fetchWhy()]);
  const eligible = metrics.filter(canBeNudged);
  const whyMessages = sendableMessages(why);
  const hasNothingToSend = eligible.length === 0 && whyMessages.length === 0;
  if (hasNothingToSend && !hasPending(loadNudgeState(), new Date())) return;

  const permitted = await ensureNotificationPermission();
  const needed = metrics.filter(
    (m) => eligible.includes(m) || whyMessages.some((w) => w.metric_id === m.id)
  );
  const entries = permitted ? (await Promise.all(needed.map(fetchRecentEntries))).flat() : [];

  await withState(async () => {
    // A newer recalculation has fresher data.
    if (run !== latestRun) return;
    const now = new Date();
    const current = loadNudgeState();
    const state = withoutExpired(withoutPendingNudges(current, now), now);
    if (!permitted) {
      // Nothing gets delivered, so nothing pending may later count as sent.
      saveNudgeState({ ...state, followUps: state.followUps.filter((f) => !isPending(f, now)) });
      return;
    }

    const isEligible = (f: FollowUp) => eligible.some((m) => m.id === f.metricId);
    const followUps = state.followUps.filter((f) => !isPending(f, now) || isEligible(f));
    const planned = planNudges({ metrics, entries, why, state, now }).map((nudge) => ({
      ...nudge,
      id: Crypto.randomUUID(),
    }));
    const scheduled = await replacePulseCheckNotifications(
      planned,
      followUps.filter((f) => isPending(f, now)),
      eligible
    );
    saveNudgeState({ ...state, followUps, nudges: [...state.nudges, ...scheduled] });
    logger.info('Pulse check recalculated', { pending: scheduled.length });
  });
}

/** Writes nudges that went out, and answers, to the history. Failures wait for the next call. */
function recordHistory(): Promise<void> {
  historyQueue = historyQueue.then(async () => {
    for (const row of unrecordedRows(loadNudgeState(), new Date())) {
      try {
        await upsertNudge(row);
        if (row.rule === 'why') await markWhyMessageSent(String(row.facts.whyMessageId), row.send_at);
        await withState(() => saveNudgeState(markRecorded(loadNudgeState(), row)));
      } catch (error) {
        logger.error('Failed to record nudge', error, { nudgeId: row.id });
      }
    }
  });
  return historyQueue;
}

const isPending = (item: { sendAt: string }, now: Date) => new Date(item.sendAt) > now;

function hasPending(state: NudgeState, now: Date): boolean {
  return [...state.nudges, ...state.followUps].some((item) => isPending(item, now));
}

/** Drops the nudges about to be replanned. */
function withoutPendingNudges(state: NudgeState, now: Date): NudgeState {
  return { ...state, nudges: state.nudges.filter((n) => !isPending(n, now)) };
}

// The connection can fail while the device still counts as online. The two
// fetches below then use what's cached, as they do when it's offline.

async function fetchMetrics(): Promise<Metric[]> {
  try {
    return await fetchUserMetrics();
  } catch (error) {
    const cached = offlineCache.getMetrics();
    if (!cached) throw error;
    return cached;
  }
}

/** Empty if nothing can be loaded, so that metric nudges carry on without it. */
async function fetchWhy(): Promise<WhyInput> {
  const [goals, messages] = await Promise.all([
    fetchGoals().catch(() => offlineCache.getGoals() ?? []),
    fetchWhyMessages().catch(() => offlineCache.getWhyMessages() ?? []),
  ]);
  return { goals, messages };
}

/** The entries its rules look at: this year's, or this week's and the complete weeks before it. */
function entriesWindow(metric: Metric, now: Date): PeriodWindow {
  if (metric.timeframe === 'yearly') return getPeriodWindow('yearly', now);
  return { start: weekWindow(now, COMPLETE_WEEKS_NEEDED).start, end: weekWindow(now).end };
}

/** The entries the planner needs for the metric, including unsynced ones. */
async function fetchRecentEntries(metric: Metric): Promise<LogEntry[]> {
  const { start, end } = entriesWindow(metric, new Date());

  let entries: LogEntry[];
  try {
    entries = await fetchPeriodLogEntries(metric.id, start, end);
  } catch {
    entries = offlineCache.getLogEntries(metric.id, start.toISOString(), end.toISOString()) ?? [];
  }
  return isLocalMode ? entries : withOfflineQueue(metric.id, entries);
}

/** Applies queued changes, which a fetch leaves out if an upload failed while online. */
function withOfflineQueue(metricId: string, entries: LogEntry[]): LogEntry[] {
  const { queue: queued, pendingDeletes } = useOfflineQueue.getState();
  const known = new Set(entries.map((e) => e.id));
  const unsynced = queued
    .filter((e) => e.metric_id === metricId && !known.has(e.id))
    .map((e) => ({ ...e, created_at: e.logged_at }));
  return [...entries, ...unsynced].filter((e) => !pendingDeletes.includes(e.id));
}
