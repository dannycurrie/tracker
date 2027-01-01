import { useEffect } from 'react';
import { openGoal, openWhereLogged } from '../navigation/navigationRef';
import { onEntryChange } from '../services/entryEvents';
import { answerNudge, handleEntryChange } from '../services/pulseCheck';
import { onPulseCheckResponse } from '../services/pulseCheckNotifications';

/**
 * Updates the pending nudges when entries change and handles the user's responses to them.
 * Launch and foreground updates come from `useHealthSync`, so that synced entries count.
 */
export function usePulseCheck(): void {
  useEffect(() => {
    const stopEntryChanges = onEntryChange(handleEntryChange);
    const stopResponses = onPulseCheckResponse((response) => {
      if ('goalId' in response) {
        openGoal(response.goalId);
        return;
      }
      const { action, rule, metricId, metricType } = response;
      if (action && rule) answerNudge({ ...response, action, rule }, metricType);
      openWhereLogged(metricId, metricType);
    });

    return () => {
      stopEntryChanges();
      stopResponses();
    };
  }, []);
}
