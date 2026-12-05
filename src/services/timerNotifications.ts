import * as Notifications from 'expo-notifications';
import { logger } from './logger';
import { Metric } from '../types';
import { POMODORO_MS } from '../utils/pomodoro';

// Local notifications are used because JS timers are suspended while the app
// is backgrounded; the OS delivers these regardless of app state.
const REMINDER_INTERVAL_SECONDS = 10 * 60;

const notificationId = (metricId: string) => `timer-reminder:${metricId}`;

export function configureTimerNotifications(): void {
  // Show reminders as banners even when the app is in the foreground.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

interface ReminderSpec {
  intervalSeconds: number;
  title: string;
  body: string;
}

// Pomodoro metrics get a "pomodoro complete" every 25 minutes instead of the
// 10-minute still-running reminder. A repeating trigger can't change its
// content, so the text doesn't number the pomodoros.
function reminderSpec(metric: Pick<Metric, 'name' | 'type'>): ReminderSpec {
  if (metric.type === 'pomodoro') {
    return {
      intervalSeconds: POMODORO_MS / 1000,
      title: `${metric.name} · pomodoro complete`,
      body: 'Keep going, or stop the timer to log it.',
    };
  }
  return {
    intervalSeconds: REMINDER_INTERVAL_SECONDS,
    title: `${metric.name} timer is still running`,
    body: 'Tap to open Tracker and stop it if you are done.',
  };
}

/**
 * Schedules a repeating notification for a running timer.
 * The repeat interval is anchored to the moment of scheduling, which is the
 * moment the timer starts.
 */
export async function scheduleTimerReminder(metric: Pick<Metric, 'id' | 'name' | 'type'>): Promise<void> {
  try {
    if (!(await ensurePermission())) return;
    const spec = reminderSpec(metric);
    await Notifications.cancelScheduledNotificationAsync(notificationId(metric.id));
    await Notifications.scheduleNotificationAsync({
      identifier: notificationId(metric.id),
      content: {
        title: spec.title,
        body: spec.body,
        data: { metricId: metric.id },
      },
      trigger: { seconds: spec.intervalSeconds, repeats: true },
    });
  } catch (error) {
    logger.error('Failed to schedule timer reminder', error);
  }
}

export async function cancelTimerReminder(metricId: string): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId(metricId));
  } catch (error) {
    logger.error('Failed to cancel timer reminder', error);
  }
}
