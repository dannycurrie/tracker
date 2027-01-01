import { useQuery } from '@tanstack/react-query';
import { Metric } from '../types';
import { fetchPeriodEntries } from '../services/logEntries';
import { getPeriodWindow } from '../utils/periods';
import { computePeriodValue } from '../utils/periodValue';

export function usePeriodValue(metric: Metric): { value: number | null; isLoading: boolean } {
  const { start, end } = getPeriodWindow(metric.timeframe);

  const { data, isLoading } = useQuery({
    queryKey: ['periodEntries', metric.id, start.toISOString(), end.toISOString()],
    queryFn: () => fetchPeriodEntries(metric.id, start, end),
    staleTime: 10_000,
  });

  if (isLoading || !data) return { value: null, isLoading };

  return { value: computePeriodValue(metric.type, data), isLoading: false };
}
