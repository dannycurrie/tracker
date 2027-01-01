import { Metric } from '../types';
import { isSummed } from '../pulseCheck/summed';
import { formatValue } from './formatValue';

type ProgressMetric = Pick<Metric, 'type' | 'timeframe' | 'status' | 'unit'>;

/** Whether a why nudge may mention the metric's progress. Never money or percentages. */
export function canShowProgress(metric: ProgressMetric): boolean {
  return (
    metric.timeframe === 'weekly' &&
    metric.status !== 'inactive' &&
    isSummed(metric.type) &&
    metric.unit !== '£' &&
    metric.unit !== '%'
  );
}

/** A week's total in words that fit a sentence: "twice", "1 hour 5 minutes", "3 pomodoros". */
export function describeAmount(metric: ProgressMetric, total: number): string {
  if (metric.type === 'timed') return describeMinutes(total);
  if (metric.type === 'pomodoro' || metric.unit) return formatValue(metric, total);
  if (total === 1) return 'once';
  return total === 2 ? 'twice' : `${total} times`;
}

function describeMinutes(total: number): string {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const hours = Math.floor(total / 60);
  const minutes = Math.round(total % 60);
  if (hours === 0) return plural(minutes, 'minute');
  return minutes === 0
    ? plural(hours, 'hour')
    : `${plural(hours, 'hour')} ${plural(minutes, 'minute')}`;
}
