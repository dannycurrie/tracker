import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from '../screens';
import { MetricType } from '../types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

let waiting: (() => void) | null = null;

/** Opens the screen where a metric is logged: its checklist, or the dashboard for other types. */
export function openWhereLogged(metricId: string, type: MetricType): void {
  openWhenReady(() => {
    if (type === 'checklist') navigationRef.navigate('Checklist', { metricId });
    else navigationRef.navigate('Dashboard');
  });
}

/** Opens the plan view at a goal. */
export function openGoal(goalId: string): void {
  openWhenReady(() => navigationRef.navigate('Plan', { goalId }));
}

/** Waits for navigation to be ready if the app is still starting. */
function openWhenReady(open: () => void): void {
  if (navigationRef.isReady()) open();
  else waiting = open;
}

export function onNavigationReady(): void {
  waiting?.();
  waiting = null;
}
