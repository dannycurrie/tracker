import { Metric } from '../types';
import { formatPomodoros } from './pomodoro';

type FormattedMetric = Pick<Metric, 'type' | 'timeframe' | 'unit'>;

/** A metric's value, or one entry's, as shown on its card and log screen. */
export function formatValue(metric: FormattedMetric, value: number | null): string {
  const { type, timeframe, unit } = metric;

  if (type === 'pomodoro') return formatPomodoros(value ?? 0);
  if (value === null && (type === 'average' || type === 'latest')) return '—';
  if (type === 'timed') return value === null ? '0' : `${value} min`;

  const amount = value ?? 0;
  if (unit || type === 'latest' || (type === 'cumulative' && timeframe === 'yearly')) {
    return formatAmount(amount, unit);
  }
  return amount.toFixed(type === 'average' ? 1 : 0);
}

function formatAmount(amount: number, unit?: string | null): string {
  const [whole, decimals] = Math.abs(amount).toFixed(2).split('.');
  // By hand, because toLocaleString varies by JS engine.
  const thousands = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  const sign = amount < 0 ? '-' : '';

  if (unit === '£') return `${sign}£${thousands}${decimals === '00' ? '' : `.${decimals}`}`;

  const trimmed = decimals.replace(/0+$/, '');
  const number = `${sign}${thousands}${trimmed && `.${trimmed}`}`;
  if (!unit) return number;
  return unit === '%' ? `${number}%` : `${number} ${unit}`;
}
