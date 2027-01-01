import { useQuery } from '@tanstack/react-query';
import { Metric } from '../types';
import { fetchPeriodEntries } from '../services/logEntries';
import { getPreviousPeriodWindow } from '../utils/periods';
import { computePeriodValue } from '../utils/periodValue';

export function usePreviousPeriodValue(metric: Metric): { value: number | null } {
  // A latest number carries forward, so there's nothing to compare it with.
  const isComparable = metric.type !== 'checklist' && metric.type !== 'latest';
  const { start, end } = getPreviousPeriodWindow(metric.timeframe);

  const { data } = useQuery({
    queryKey: ['previousPeriodEntries', metric.id, start.toISOString(), end.toISOString()],
    queryFn: () => fetchPeriodEntries(metric.id, start, end),
    staleTime: Infinity,
    enabled: isComparable,
  });

  if (!isComparable || !data || data.length === 0) return { value: null };

  const aggregate = computePeriodValue(metric.type, data);

  return { value: aggregate === 0 ? null : aggregate };
}
