import { Metric, MetricTimeframe } from '../types';

export interface PeriodSection {
  key: MetricTimeframe;
  title: string;
  metrics: Metric[];
}

const SECTIONS: { key: MetricTimeframe; title: string }[] = [
  { key: 'weekly', title: 'This week' },
  { key: 'monthly', title: 'This month' },
  { key: 'yearly', title: 'This year' },
];

/** This week, this month and this year, in that order, leaving out any without metrics. */
export function groupByPeriod(metrics: Metric[]): PeriodSection[] {
  const sorted = [...metrics].sort((a, b) => a.display_order - b.display_order);
  return SECTIONS.map((section) => ({
    ...section,
    metrics: sorted.filter((m) => m.timeframe === section.key),
  })).filter((section) => section.metrics.length > 0);
}
