import { useEffect, useState } from 'react';
import { isLocalMode } from '../config/mode';
import { logger } from '../services/logger';
import { requestRecalculation } from '../services/pulseCheck';
import { queryClient } from '../services/queryClient';
import { hasStoredSession, supabase } from '../services/supabase';
import { drainQueue } from '../services/syncQueue';

export type SessionStatus = 'loading' | 'signed_in' | 'signed_out';

/** Whether to show the app or the sign-in screen. Local mode has no account. */
export function useSession(): SessionStatus {
  const [status, setStatus] = useState<SessionStatus>(isLocalMode ? 'signed_in' : 'loading');

  useEffect(() => {
    if (isLocalMode) return;

    hasStoredSession()
      .then((stored) => setStatus(stored ? 'signed_in' : 'signed_out'))
      .catch((error) => {
        // Show the app: it works from its cache, and can't reach the DB without a session.
        logger.error('Failed to read the stored session', error);
        setStatus('signed_in');
      });

    const { data } = supabase!.auth.onAuthStateChange((event) => {
      // Sent only when the user signs out or the server rejects the session, not when offline.
      if (event === 'SIGNED_OUT') setStatus('signed_out');
      if (event === 'SIGNED_IN') setStatus('signed_in');
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        // Supabase calls made inside this callback deadlock.
        setTimeout(catchUp, 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return status;
}

/** Uploads and reloads whatever failed while there was no valid session. */
function catchUp(): void {
  drainQueue()
    .catch((error) => logger.error('Failed to drain the offline queue', error))
    .then(() => {
      queryClient.invalidateQueries();
      requestRecalculation();
    });
}
