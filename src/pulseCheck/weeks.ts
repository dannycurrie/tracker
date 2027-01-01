import { LogEntry, Metric } from '../types';
import { getPeriodWindow, PeriodWindow } from '../utils/periods';
import { computePeriodValue } from '../utils/periodValue';

/** The week containing `at`, or the one `weeksBack` before it. */
export function weekWindow(at: Date, weeksBack = 0): PeriodWindow {
  const day = new Date(at);
  day.setDate(day.getDate() - weeksBack * 7);
  return getPeriodWindow('weekly', day);
}

export function entriesInWeek(entries: LogEntry[], at: Date, weeksBack = 0): LogEntry[] {
  const { start, end } = weekWindow(at, weeksBack);
  return entries.filter((e) => {
    const loggedAt = new Date(e.logged_at);
    return loggedAt >= start && loggedAt < end;
  });
}

/** A summed metric's total for the week. Not for average metrics, which have no total. */
export function weekTotal(metric: Metric, entries: LogEntry[], at: Date, weeksBack = 0): number {
  return computePeriodValue(metric.type, entriesInWeek(entries, at, weeksBack)) ?? 0;
}
