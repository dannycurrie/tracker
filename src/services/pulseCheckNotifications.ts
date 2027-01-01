import * as Notifications from 'expo-notifications';
import { promisesTomorrow } from '../pulseCheck/answers';
import { FollowUp, NudgeAction, NudgeRule, ScheduledNudge } from '../pulseCheck/types';
import { Metric, MetricType } from '../types';
import { logger } from './logger';

// Everything the pulse check schedules carries this prefix, so replacing it
// never touches timer reminders.
const PREFIX = 'pulse-check:';
const nudgeIdentifier = (nudgeId: string) => `${PREFIX}nudge:${nudgeId}`;
const followUpIdentifier = (nudgeId: string) => `${PREFIX}follow-up:${nudgeId}`;

// Category identifiers can't contain ':' or '-'.
const TONIGHT_CATEGORY = 'pulseCheckTonight';
const TOMORROW_CATEGORY = 'pulseCheckTomorrow';

type NotificationMetric = Pick<Metric, 'id' | 'name' | 'type'>;

interface MetricNotificationData {
  metricId: string;
  metricName: string;
  metricType: MetricType;
  nudgeId: string;
  rule?: NudgeRule; // nudges only
}

/** A why nudge, which is about a goal. */
interface GoalNotificationData {
  goalId: string;
  nudgeId: string;
}

type NotificationData = MetricNotificationData | GoalNotificationData;

/** With the button pressed, or null for a tap on the notification itself. */
export type PulseCheckResponse = NotificationData & { action: NudgeAction | null };

/** Registers the answer buttons. */
export function configurePulseCheckNotifications(): void {
  // Both buttons open the app: once it has been killed, answering without
  // opening it isn't reliable in SDK 51.
  const button = (identifier: NudgeAction, buttonTitle: string) => ({
    identifier,
    buttonTitle,
    options: { opensAppToForeground: true },
  });
  const notThisWeek = button('not_this_week', 'Not this week');
  Promise.all([
    Notifications.setNotificationCategoryAsync(TONIGHT_CATEGORY, [
      button('yes', 'Yes, tonight'),
      notThisWeek,
    ]),
    Notifications.setNotificationCategoryAsync(TOMORROW_CATEGORY, [
      button('yes', 'Yes, tomorrow'),
      notThisWeek,
    ]),
  ]).catch((error) => logger.error('Failed to register nudge buttons', error));
}

/** Replaces all pending pulse check notifications. Returns the nudges that were scheduled. */
export async function replacePulseCheckNotifications(
  nudges: ScheduledNudge[],
  followUps: FollowUp[],
  metrics: NotificationMetric[]
): Promise<ScheduledNudge[]> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending
      .filter((n) => n.identifier.startsWith(PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier))
  );

  for (const followUp of followUps) {
    const metric = metrics.find((m) => m.id === followUp.metricId);
    if (metric) await scheduleFollowUp(followUp, metric);
  }

  const scheduled: ScheduledNudge[] = [];
  for (const nudge of nudges) {
    const data = nudgeData(nudge, metrics);
    if (data && (await schedule(nudgeIdentifier(nudge.id), nudge, data, categoryFor(nudge)))) {
      scheduled.push(nudge);
    }
  }
  return scheduled;
}

function nudgeData(nudge: ScheduledNudge, metrics: NotificationMetric[]): NotificationData | null {
  const { id: nudgeId, rule, goalId } = nudge;
  if (rule === 'why') return goalId ? { goalId, nudgeId } : null;
  const metric = metrics.find((m) => m.id === nudge.metricId);
  return metric ? { ...metricData(metric), nudgeId, rule } : null;
}

export function scheduleFollowUp(followUp: FollowUp, metric: NotificationMetric): Promise<boolean> {
  return schedule(followUpIdentifier(followUp.nudgeId), followUp, {
    ...metricData(metric),
    nudgeId: followUp.nudgeId,
  });
}

export async function cancelFollowUp(followUp: FollowUp): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(followUpIdentifier(followUp.nudgeId));
}

const metricData = (metric: NotificationMetric) => ({
  metricId: metric.id,
  metricName: metric.name,
  metricType: metric.type,
});

function categoryFor(nudge: ScheduledNudge): string | undefined {
  if (nudge.actions.length === 0) return undefined;
  return promisesTomorrow(nudge.rule) ? TOMORROW_CATEGORY : TONIGHT_CATEGORY;
}

async function schedule(
  identifier: string,
  { message, sendAt }: { message: string; sendAt: string },
  data: NotificationData,
  categoryIdentifier?: string
): Promise<boolean> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        body: message,
        data: { ...data },
        ...(categoryIdentifier ? { categoryIdentifier } : {}),
      },
      trigger: { date: new Date(sendAt) },
    });
    return true;
  } catch (error) {
    logger.error('Failed to schedule pulse check notification', error, { identifier });
    return false;
  }
}

/**
 * Calls back when the user responds to a pulse check notification, including
 * the response that launched the app.
 */
export function onPulseCheckResponse(callback: (response: PulseCheckResponse) => void): () => void {
  // The response that launched the app can arrive both ways below.
  const handled = new Set<string>();

  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    const { identifier, content } = response.notification.request;
    if (!identifier.startsWith(PREFIX)) return;
    const key = `${identifier}|${response.actionIdentifier}`;
    if (handled.has(key)) return;
    handled.add(key);
    // Otherwise a JS reload would handle it again.
    Notifications.clearLastNotificationResponseAsync().catch(() => {});

    const { actionIdentifier } = response;
    const isButton = actionIdentifier === 'yes' || actionIdentifier === 'not_this_week';
    callback({
      ...(content.data as unknown as NotificationData),
      action: isButton ? actionIdentifier : null,
    });
  };

  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  Notifications.getLastNotificationResponseAsync()
    .then(handle)
    .catch((error) => logger.error('Failed to read last notification response', error));
  return () => subscription.remove();
}
