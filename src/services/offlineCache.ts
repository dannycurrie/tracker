import { createKV } from '../utils/storage';
import { EntryValue, Goal, Metric, LogEntry, WhyMessage } from '../types';

const kv = createKV('offline-cache');

export const offlineCache = {
  getMetrics(): Metric[] | null {
    const raw = kv.getString('metrics');
    return raw ? (JSON.parse(raw) as Metric[]) : null;
  },
  setMetrics(metrics: Metric[]): void {
    kv.set('metrics', JSON.stringify(metrics));
  },

  getGoals(): Goal[] | null {
    const raw = kv.getString('goals');
    return raw ? (JSON.parse(raw) as Goal[]) : null;
  },
  setGoals(goals: Goal[]): void {
    kv.set('goals', JSON.stringify(goals));
  },

  getWhyMessages(): WhyMessage[] | null {
    const raw = kv.getString('why-messages');
    return raw ? (JSON.parse(raw) as WhyMessage[]) : null;
  },
  setWhyMessages(messages: WhyMessage[]): void {
    kv.set('why-messages', JSON.stringify(messages));
  },

  getPeriodValues(metricId: string, start: string, end: string): EntryValue[] | null {
    const raw = kv.getString(`pv:${metricId}:${start}:${end}`);
    return raw ? (JSON.parse(raw) as EntryValue[]) : null;
  },
  setPeriodValues(metricId: string, start: string, end: string, values: EntryValue[]): void {
    kv.set(`pv:${metricId}:${start}:${end}`, JSON.stringify(values));
  },

  getLogEntries(metricId: string, start: string, end: string): LogEntry[] | null {
    const raw = kv.getString(`le:${metricId}:${start}:${end}`);
    return raw ? (JSON.parse(raw) as LogEntry[]) : null;
  },
  setLogEntries(metricId: string, start: string, end: string, entries: LogEntry[]): void {
    kv.set(`le:${metricId}:${start}:${end}`, JSON.stringify(entries));
  },
};
