import { useQuery } from '@tanstack/react-query';
import { Metric, LogEntry } from '../types';
import { fetchPeriodLogEntries } from '../services/logEntries';
import { getValueWindow } from '../utils/periods';

/** The entries behind the metric's current value, newest first. */
export function usePeriodLogEntries(metric: Metric): { entries: LogEntry[]; isLoading: boolean } {
  const { start, end } = getValueWindow(metric);

  const { data, isLoading } = useQuery({
    queryKey: ['periodLogEntries', metric.id, start.toISOString(), end.toISOString()],
    queryFn: () => fetchPeriodLogEntries(metric.id, start, end),
    staleTime: 10_000,
  });

  return { entries: data ?? [], isLoading };
}
