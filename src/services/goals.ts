import NetInfo from '@react-native-community/netinfo';
import { isLocalMode } from '../config/mode';
import { Goal } from '../types';
import { localDb } from './localDb';
import { offlineCache } from './offlineCache';
import { supabase } from './supabase';

/** Every goal, in display order. Goals are only edited in the DB. */
export async function fetchGoals(): Promise<Goal[]> {
  if (isLocalMode) return localDb.fetchGoals();

  const net = await NetInfo.fetch();
  if (!net.isConnected) return offlineCache.getGoals() ?? [];

  const { data, error } = await supabase!
    .from('goals')
    .select('*') // not a column list, so a build can ship before a new column's migration has run
    .order('display_order', { ascending: true });
  if (error) throw error;
  const goals = (data as Goal[]) ?? [];
  offlineCache.setGoals(goals);
  return goals;
}
