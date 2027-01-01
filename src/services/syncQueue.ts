import { supabase } from './supabase';
import { isLocalMode } from '../config/mode';
import { useOfflineQueue } from '../store/offlineQueue';
import { queryClient } from './queryClient';
import { logger } from './logger';
import { announceEntryChange } from './entryEvents';

/**
 * Uploads queued changes. Each one stays queued until it has been uploaded, so closing the app
 * part-way loses nothing. Uploading one twice is harmless.
 */
export async function drainQueue(): Promise<void> {
  if (isLocalMode) return;

  const { queue: entries, pendingDeletes: deleteIds, remove, removeDeletion } =
    useOfflineQueue.getState();

  if (entries.length === 0 && deleteIds.length === 0) return;

  let inserted = 0;
  let deleted = 0;

  for (const entry of entries) {
    try {
      const { error } = await supabase!.from('log_entries').upsert(
        {
          id: entry.id,
          metric_id: entry.metric_id,
          value: entry.value,
          logged_at: entry.logged_at,
          session_start_at: entry.session_start_at,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
      if (error) throw error;
      remove(entry.id);
      inserted++;
    } catch (err) {
      logger.error('Failed to sync log entry', err, { entryId: entry.id, metricId: entry.metric_id });
    }
  }

  for (const id of deleteIds) {
    try {
      const { error } = await supabase!.from('log_entries').delete().eq('id', id);
      if (error) throw error;
      removeDeletion(id);
      deleted++;
    } catch (err) {
      logger.error('Failed to sync log entry deletion', err, { id });
    }
  }

  logger.info('Offline queue drained', {
    inserted,
    deleted,
    failed: entries.length + deleteIds.length - inserted - deleted,
  });

  queryClient.invalidateQueries({ queryKey: ['periodEntries'] });
  queryClient.invalidateQueries({ queryKey: ['periodLogEntries'] });
  announceEntryChange({ type: 'synced' });
}
