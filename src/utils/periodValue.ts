import { MetricType } from '../types';
import { computeMean } from './averageCalc';

/** Rolls a period's entries up into one value: the mean for average metrics, otherwise the sum. */
export function computePeriodValue(type: MetricType, entries: { value: number }[]): number | null {
  const values = entries.map((e) => e.value);
  if (type === 'average') return computeMean(values);
  return values.reduce((acc, v) => acc + v, 0);
}
