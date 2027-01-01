import { isLocalMode } from '../config/mode';
import { NudgeRow } from '../pulseCheck/history';
import { localDb } from './localDb';
import { supabase } from './supabase';

/** Writes a nudge to the history. Safe to repeat: a later write replaces the earlier one. */
export async function upsertNudge(row: NudgeRow): Promise<void> {
  if (isLocalMode) {
    localDb.upsertNudge(row);
    return;
  }
  const { error } = await supabase!.from('nudges').upsert(row, { onConflict: 'id' });
  if (error) throw error;
}
