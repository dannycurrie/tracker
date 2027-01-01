import { createNavigationContainerRef } from '@react-navigation/native';
import type { RootStackParamList } from '../screens';
import { MetricType } from '../types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

let waiting: (() => void) | null = null;

/** Opens a metric's log screen, once navigation is ready if the app is still starting. */
export function openMetricLog(metricId: string, type: MetricType): void {
  const open = () =>
    navigationRef.navigate(type === 'checklist' ? 'Checklist' : 'MetricLog', { metricId });
  if (navigationRef.isReady()) open();
  else waiting = open;
}

export function onNavigationReady(): void {
  waiting?.();
  waiting = null;
}
