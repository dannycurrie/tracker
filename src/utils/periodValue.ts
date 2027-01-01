import { EntryValue, MetricType } from '../types';
import { computeMean } from './averageCalc';

/**
 * Rolls entries up into one value: the mean for average metrics, the most recent for latest ones,
 * otherwise the sum. For latest metrics, pass everything logged before the period ends.
 */
export function computePeriodValue(type: MetricType, entries: EntryValue[]): number | null {
  if (type === 'latest') {
    if (entries.length === 0) return null;
    return entries.reduce((a, b) => (Date.parse(b.logged_at) >= Date.parse(a.logged_at) ? b : a))
      .value;
  }
  const values = entries.map((e) => e.value);
  if (type === 'average') return computeMean(values);
  return values.reduce((acc, v) => acc + v, 0);
}
