import NetInfo from '@react-native-community/netinfo';
import { supabase } from './supabase';
import { logger } from './logger';
import { localDb } from './localDb';
import { offlineCache } from './offlineCache';
import { isLocalMode } from '../config/mode';
import { useOfflineQueue } from '../store/offlineQueue';
import { EntryValue, LogEntry, PendingLogEntry } from '../types';
import { queryClient } from './queryClient';
import { announceEntryChange } from './entryEvents';

export interface InsertLogEntryParams {
  id: string;
  metricId: string;
  value: number;
  loggedAt?: Date;
  sessionStartAt?: string;
}

export async function fetchPeriodEntries(
  metricId: string,
  periodStart: Date,
  periodEnd: Date
): Promise<EntryValue[]> {
  if (isLocalMode) return localDb.fetchPeriodEntries(metricId, periodStart, periodEnd);

  const startIso = periodStart.toISOString();
  const endIso = periodEnd.toISOString();

  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    const cached = offlineCache.getPeriodValues(metricId, startIso, endIso) ?? [];
    return [...cached, ...pendingValuesInPeriod(metricId, startIso, endIso)];
  }

  const { data, error } = await supabase!
    .from('log_entries')
    .select('value, logged_at')
    .eq('metric_id', metricId)
    .gte('logged_at', startIso)
    .lt('logged_at', endIso)
    .order('logged_at', { ascending: false });

  if (error) throw error;
  const values = (data ?? []) as EntryValue[];
  offlineCache.setPeriodValues(metricId, startIso, endIso, values);
  return values;
}

export async function fetchPeriodLogEntries(
  metricId: string,
  periodStart: Date,
  periodEnd: Date
): Promise<LogEntry[]> {
  if (isLocalMode) return localDb.fetchPeriodLogEntries(metricId, periodStart, periodEnd);

  const startIso = periodStart.toISOString();
  const endIso = periodEnd.toISOString();

  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    const pendingDeletes = new Set(useOfflineQueue.getState().pendingDeletes);
    const cached = (offlineCache.getLogEntries(metricId, startIso, endIso) ?? []).filter(
      (e) => !pendingDeletes.has(e.id)
    );
    const pending = pendingEntriesInPeriod(metricId, startIso, endIso).filter(
      (e) => !pendingDeletes.has(e.id)
    );
    return [...cached, ...pending].sort((a, b) => b.logged_at.localeCompare(a.logged_at));
  }

  const { data, error } = await supabase!
    .from('log_entries')
    .select('*')
    .eq('metric_id', metricId)
    .gte('logged_at', startIso)
    .lt('logged_at', endIso)
    .order('logged_at', { ascending: false });

  if (error) throw error;
  const entries = (data as LogEntry[]) ?? [];
  offlineCache.setLogEntries(metricId, startIso, endIso, entries);
  return entries;
}

function pendingEntriesInPeriod(metricId: string, startIso: string, endIso: string): LogEntry[] {
  return useOfflineQueue
    .getState()
    .peek()
    .filter((e) => e.metric_id === metricId && e.logged_at >= startIso && e.logged_at < endIso)
    .map((e) => ({
      id: e.id,
      metric_id: e.metric_id,
      value: e.value,
      logged_at: e.logged_at,
      session_start_at: e.session_start_at,
      created_at: e.logged_at,
    }));
}

function pendingValuesInPeriod(metricId: string, startIso: string, endIso: string): EntryValue[] {
  const pendingDeletes = new Set(useOfflineQueue.getState().pendingDeletes);
  return pendingEntriesInPeriod(metricId, startIso, endIso)
    .filter((e) => !pendingDeletes.has(e.id))
    .map((e) => ({ value: e.value, logged_at: e.logged_at }));
}

export async function deleteLogEntry(id: string, metricId: string): Promise<void> {
  if (isLocalMode) {
    localDb.deleteLogEntry(id);
    invalidatePeriodEntries(metricId);
    announceEntryChange({ type: 'deleted', metricId });
    return;
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    logger.info('Offline — queuing log entry deletion', { id });
    useOfflineQueue.getState().enqueueDeletion(id);
    optimisticallyRemoveEntry(id, metricId);
    announceEntryChange({ type: 'deleted', metricId });
    return;
  }

  const { error } = await supabase!.from('log_entries').delete().eq('id', id);
  if (error) {
    logger.error('Failed to delete log entry', error, { id });
    throw error;
  }
  invalidatePeriodEntries(metricId);
  announceEntryChange({ type: 'deleted', metricId });
}

export async function insertLogEntry(params: InsertLogEntryParams): Promise<void> {
  const { id, metricId, value, sessionStartAt } = params;
  const loggedAt = (params.loggedAt ?? new Date()).toISOString();

  const entry: PendingLogEntry = {
    id,
    metric_id: metricId,
    value,
    logged_at: loggedAt,
    session_start_at: sessionStartAt ?? null,
  };

  if (isLocalMode) {
    localDb.insertLogEntry(entry);
    invalidatePeriodEntries(metricId);
    announceEntryChange({ type: 'logged', metricId, loggedAt });
    return;
  }

  const net = await NetInfo.fetch();
  if (!net.isConnected) {
    logger.info('Offline — queuing log entry', { metricId, value });
    useOfflineQueue.getState().enqueue(entry);
    optimisticallyAddEntry(entry);
    announceEntryChange({ type: 'logged', metricId, loggedAt });
    return;
  }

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

  if (error) {
    logger.error('Failed to insert log entry, queuing for retry', error, { metricId, value });
    useOfflineQueue.getState().enqueue(entry);
    optimisticallyAddEntry(entry);
    announceEntryChange({ type: 'logged', metricId, loggedAt });
    return;
  }
  invalidatePeriodEntries(metricId);
  announceEntryChange({ type: 'logged', metricId, loggedAt });
}

export async function deleteLogEntriesForPeriod(
  metricId: string,
  periodStart: Date,
  periodEnd: Date
): Promise<void> {
  if (isLocalMode) {
    localDb.deleteLogEntriesForPeriod(metricId, periodStart, periodEnd);
    invalidatePeriodEntries(metricId);
    announceEntryChange({ type: 'deleted', metricId });
    return;
  }

  const { error } = await supabase!
    .from('log_entries')
    .delete()
    .eq('metric_id', metricId)
    .gte('logged_at', periodStart.toISOString())
    .lt('logged_at', periodEnd.toISOString());

  if (error) {
    logger.error('Failed to delete log entries for period', error, { metricId });
    throw error;
  }
  invalidatePeriodEntries(metricId);
  announceEntryChange({ type: 'deleted', metricId });
}

function invalidatePeriodEntries(metricId: string): void {
  queryClient.invalidateQueries({ queryKey: ['periodEntries', metricId] });
  queryClient.invalidateQueries({ queryKey: ['periodLogEntries', metricId] });
}

function optimisticallyAddEntry(entry: PendingLogEntry): void {
  queryClient.setQueriesData<EntryValue[]>(
    { queryKey: ['periodEntries', entry.metric_id] },
    (old) => (old ?? []).concat({ value: entry.value, logged_at: entry.logged_at })
  );
  queryClient.setQueriesData<LogEntry[]>(
    { queryKey: ['periodLogEntries', entry.metric_id] },
    (old) => [
      {
        id: entry.id,
        metric_id: entry.metric_id,
        value: entry.value,
        logged_at: entry.logged_at,
        session_start_at: entry.session_start_at,
        created_at: new Date().toISOString(),
      },
      ...(old ?? []),
    ]
  );
}

function optimisticallyRemoveEntry(id: string, metricId: string): void {
  // Find the entry in the in-memory cache before removing it
  const cached = queryClient.getQueriesData<LogEntry[]>({ queryKey: ['periodLogEntries', metricId] });
  let removed: LogEntry | undefined;
  for (const [, data] of cached) {
    removed = data?.find((e) => e.id === id);
    if (removed) break;
  }

  queryClient.setQueriesData<LogEntry[]>(
    { queryKey: ['periodLogEntries', metricId] },
    (old) => (old ?? []).filter((e) => e.id !== id)
  );

  if (removed) {
    const { value, logged_at } = removed;
    queryClient.setQueriesData<EntryValue[]>(
      { queryKey: ['periodEntries', metricId] },
      (old) => {
        if (!old) return old;
        const idx = old.findIndex((e) => e.value === value && e.logged_at === logged_at);
        return idx === -1 ? old : [...old.slice(0, idx), ...old.slice(idx + 1)];
      }
    );
  }
}
