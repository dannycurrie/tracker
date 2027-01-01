import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { queryClient } from '../services/queryClient';

/**
 * Renders the screen again when the app returns to the foreground, because the day or week may have
 * changed, and refetches anything stale.
 */
export function useRefreshOnForeground(): void {
  const [, setRefreshes] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setRefreshes((n) => n + 1);
      void queryClient.refetchQueries({ type: 'active', stale: true });
    });
    return () => subscription.remove();
  }, []);
}
