import { useEffect } from 'react';
import { AppState } from 'react-native';
import { syncRunningWorkouts, syncSleepSessions, syncMindfulMinutes } from '../services/healthSync';
import { logger } from '../services/logger';

const SYNC_TIMEOUT_MS = 10_000;

async function runAllSyncs(): Promise<void> {
  // Each sync catches its own failure, so one failing doesn't end the wait for the others.
  const syncs = Promise.all([
    syncRunningWorkouts().catch((error) => logger.error('Health sync failed', error)),
    syncSleepSessions().catch((error) => logger.error('Sleep sync failed', error)),
    syncMindfulMinutes().catch((error) => logger.error('Mindful sync failed', error)),
  ]);
  // HealthKit may never call back.
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, SYNC_TIMEOUT_MS));
  await Promise.race([syncs, timeout]);
}

/**
 * Syncs Apple Health on launch and on foreground. `onSynced` runs once per sync, whether it
 * succeeded, failed or timed out. Pass a stable function: a new one starts another sync.
 */
export function useHealthSync(onSynced: () => void): void {
  useEffect(() => {
    runAllSyncs().then(onSynced);

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        runAllSyncs().then(onSynced);
      }
    });

    return () => subscription.remove();
  }, [onSynced]);
}
