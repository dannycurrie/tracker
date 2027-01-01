import { createClient } from '@supabase/supabase-js';
import type { Goal, Metric } from '../../src/types';
import { Config } from './config';

/** The goal fields the API exposes. `why` is private, so it's never selected. */
export type GoalRow = Pick<Goal, 'id' | 'name' | 'year' | 'display_order'>;

export type MetricRow = Metric & { goal?: GoalRow | null };

export interface LogEntryRow {
  id: string;
  metric_id: string;
  value: number;
  logged_at: string;
}

export interface MetricsStore {
  /** All metrics created before `createdBefore`, each with its goal, in `display_order`. */
  listMetrics(options: { createdBefore: Date }): Promise<MetricRow[]>;
  /** Every log entry for `metricIds` with `logged_at` in [from, to). */
  listLogEntries(options: { metricIds: string[]; from: Date; to: Date }): Promise<LogEntryRow[]>;
  /** Each metric's most recent log entry before `before`. Metrics without one are left out. */
  listLastEntriesBefore(options: { metricIds: string[]; before: Date }): Promise<LogEntryRow[]>;
}

// PostgREST caps rows per response (1000 by default, and the project can lower it),
// so page until an empty page rather than trusting a short one to mean "done".
const PAGE_SIZE = 1000;

// The goal is joined through a named foreign key because `nudges` also links metrics to
// goals, which can make a plain `goals(...)` ambiguous.
const METRIC_COLUMNS =
  'id, name, type, timeframe, source, display_order, created_at, checklist_items, status, ' +
  'target, quarter_targets, unit, goal:goals!metrics_goal_id_fkey(id, name, year, display_order)';
const ENTRY_COLUMNS = 'id, metric_id, value, logged_at';

export function createSupabaseStore(config: Config): MetricsStore {
  // The DB is single-tenant (no user_id), so there is no owner filter.
  // The secret key bypasses the owner-only RLS policies (prds/009-db-lockdown.md).
  const supabase = createClient(config.supabaseUrl, config.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async listMetrics({ createdBefore }) {
      const { data, error } = await supabase
        .from('metrics')
        .select(METRIC_COLUMNS)
        .lt('created_at', createdBefore.toISOString())
        .order('display_order', { ascending: true });

      if (error) throw new Error(`Failed to fetch metrics: ${error.message}`);
      return ((data ?? []) as unknown as MetricRow[]).map(withNumericTargets);
    },

    async listLogEntries({ metricIds, from, to }) {
      if (metricIds.length === 0) return [];

      const rows: LogEntryRow[] = [];
      for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase
          .from('log_entries')
          .select(ENTRY_COLUMNS)
          .in('metric_id', metricIds)
          .gte('logged_at', from.toISOString())
          .lt('logged_at', to.toISOString())
          .order('logged_at', { ascending: true })
          .order('id', { ascending: true })
          .range(offset, offset + PAGE_SIZE - 1);

        if (error) throw new Error(`Failed to fetch log entries: ${error.message}`);
        if (!data || data.length === 0) return rows;
        rows.push(...data.map(withNumericValue));
      }
    },

    async listLastEntriesBefore({ metricIds, before }) {
      // One small indexed lookup per metric, so a long history is never read.
      const found = await Promise.all(
        metricIds.map(async (metricId) => {
          const { data, error } = await supabase
            .from('log_entries')
            .select(ENTRY_COLUMNS)
            .eq('metric_id', metricId)
            .lt('logged_at', before.toISOString())
            .order('logged_at', { ascending: false })
            .order('id', { ascending: false })
            .limit(1);

          if (error) throw new Error(`Failed to fetch last log entries: ${error.message}`);
          return data ?? [];
        })
      );
      return found.flat().map(withNumericValue);
    },
  };
}

// NUMERIC can arrive as a string; the app's aggregation and API callers expect numbers.
function withNumericValue(row: LogEntryRow): LogEntryRow {
  return { ...row, value: Number(row.value) };
}

function withNumericTargets(row: MetricRow): MetricRow {
  return {
    ...row,
    target: row.target == null ? null : Number(row.target),
    quarter_targets: row.quarter_targets?.map(Number) ?? null,
  };
}
