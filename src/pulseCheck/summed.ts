import { MetricType } from '../types';

const SUMMED_TYPES: MetricType[] = ['cumulative', 'timed', 'pomodoro'];

/** Whether a metric's value is a running total of its entries. */
export function isSummed(type: MetricType): boolean {
  return SUMMED_TYPES.includes(type);
}
