import { createClient } from '@supabase/supabase-js';
import type { WhyMessage } from '../../../src/types';
import { Config } from '../config';
import type { WhyGoal, WhyMetric, WhyStore } from './job';

/** The job's own access to the DB. The Metrics API's store never reads `why`. */
export function createWhyStore(config: Pick<Config, 'supabaseUrl' | 'supabaseSecretKey'>): WhyStore {
  const supabase = createClient(config.supabaseUrl, config.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    async listGoals(year) {
      const { data, error } = await supabase
        .from('goals')
        .select('id, name, why')
        .eq('year', year)
        .order('display_order', { ascending: true });
      if (error) throw new Error(`Failed to fetch goals: ${error.message}`);
      return (data ?? []) as WhyGoal[];
    },

    async listMetrics(goalIds) {
      const { data, error } = await supabase
        .from('metrics')
        .select('id, name, type, timeframe, status, unit, goal_id')
        .in('goal_id', goalIds)
        .order('display_order', { ascending: true });
      if (error) throw new Error(`Failed to fetch metrics: ${error.message}`);
      return (data ?? []) as WhyMetric[];
    },

    async listMessages(goalIds) {
      const { data, error } = await supabase
        .from('why_messages')
        .select('id, goal_id, why, kind, metric_id, message, created_at, sent_at')
        .in('goal_id', goalIds)
        .order('created_at', { ascending: true });
      if (error) throw new Error(`Failed to fetch why messages: ${error.message}`);
      return (data ?? []) as WhyMessage[];
    },

    async addMessages(messages) {
      const { error } = await supabase.from('why_messages').insert(messages);
      if (error) throw new Error(`Failed to add why messages: ${error.code}`); // details can quote the text
    },

    async removeMessages(ids) {
      // Still unsent, in case the app has used one since it was listed.
      const { error } = await supabase.from('why_messages').delete().in('id', ids).is('sent_at', null);
      if (error) throw new Error(`Failed to remove why messages: ${error.message}`);
    },
  };
}
