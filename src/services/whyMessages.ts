import NetInfo from '@react-native-community/netinfo';
import { isLocalMode } from '../config/mode';
import { WhyMessage } from '../types';
import { localDb } from './localDb';
import { offlineCache } from './offlineCache';
import { supabase } from './supabase';

/** Every why nudge Claude has written, sent or not. */
export async function fetchWhyMessages(): Promise<WhyMessage[]> {
  if (isLocalMode) return localDb.fetchWhyMessages();

  const net = await NetInfo.fetch();
  if (!net.isConnected) return offlineCache.getWhyMessages() ?? [];

  const { data, error } = await supabase!
    .from('why_messages')
    .select('id, goal_id, why, kind, metric_id, message, created_at, sent_at');
  if (error) throw error;
  const messages = (data as WhyMessage[]) ?? [];
  offlineCache.setWhyMessages(messages);
  return messages;
}

/** Records that a message has gone out, so that it's never used again. Safe to repeat. */
export async function markWhyMessageSent(id: string, sentAt: string): Promise<void> {
  if (isLocalMode) {
    localDb.markWhyMessageSent(id, sentAt);
    return;
  }
  const { error } = await supabase!.from('why_messages').update({ sent_at: sentAt }).eq('id', id);
  if (error) throw error;
}
