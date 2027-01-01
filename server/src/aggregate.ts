import { stableChecklistItemId } from '../../src/utils/checklist';
import { computePeriodValue } from '../../src/utils/periodValue';
import { BucketSize, formatInZone, PeriodWindow, periodsOverlapping } from './periods';
import { LogEntryRow, MetricRow } from './store';
import { Granularity, TimeWindow } from './window';

export interface MetricPlan {
  metric: MetricRow;
  periods: PeriodWindow[];
}

interface BasePeriodSummary {
  start: string;
  end: string;
  partial: boolean;
  entryCount: number;
}

export type PeriodSummary =
  | (BasePeriodSummary & { value: number | null })
  | (BasePeriodSummary & { value: number; total: number; items: { label: string; checked: boolean }[] });

/** One query's worth of log entries. */
export interface EntryFetch {
  metricIds: string[];
  /** The `latest` metrics in `metricIds`, which also need their last entry before `from`. */
  latestMetricIds: string[];
  from: Date;
  to: Date;
}

/**
 * Works out which periods each metric reports, plus the log entries needed to compute
 * them all: the request window widened to whole periods. Yearly buckets are fetched
 * separately, so they don't widen every other metric's window to a whole year.
 */
export function planPeriods(
  metrics: MetricRow[],
  window: TimeWindow,
  tz: string,
  granularity: Granularity = 'period'
): { plans: MetricPlan[]; fetches: EntryFetch[] } {
  const sized = metrics.map((metric) => {
    const size = bucketSize(metric, granularity);
    return { size, plan: { metric, periods: reportedPeriods(metric, size, window, tz) } };
  });

  const plans = sized.map((s) => s.plan);
  const yearly = sized.filter((s) => s.size === 'yearly').map((s) => s.plan);
  const shorter = sized.filter((s) => s.size !== 'yearly').map((s) => s.plan);
  return { plans, fetches: [shorter, yearly].flatMap(planFetch) };
}

function planFetch(plans: MetricPlan[]): EntryFetch[] {
  const reporting = plans.filter((p) => p.periods.length > 0);
  if (reporting.length === 0) return [];

  const periods = reporting.flatMap((p) => p.periods);
  return [
    {
      metricIds: reporting.map((p) => p.metric.id),
      latestMetricIds: reporting.filter((p) => p.metric.type === 'latest').map((p) => p.metric.id),
      from: new Date(Math.min(...periods.map((p) => p.start.getTime()))),
      to: new Date(Math.max(...periods.map((p) => p.end.getTime()))),
    },
  ];
}

/** Each period's value is computed over the whole period, even when the window only covers part of it. */
export function summarisePeriods(
  plan: MetricPlan,
  entries: LogEntryRow[],
  window: TimeWindow,
  tz: string
): PeriodSummary[] {
  const own = entries.filter((e) => e.metric_id === plan.metric.id);

  return plan.periods.map((period) => {
    const inPeriod = own.filter((e) => {
      const t = Date.parse(e.logged_at);
      return t >= period.start.getTime() && t < period.end.getTime();
    });
    const base = {
      start: formatInZone(period.start, tz),
      end: formatInZone(period.end, tz),
      partial: period.start < window.from || period.end > window.to,
      entryCount: inPeriod.length,
    };

    if (plan.metric.type === 'checklist') {
      return { ...base, ...checklistState(plan.metric, period, inPeriod) };
    }
    // A `latest` value carries forward, so it's computed from everything before the period's end.
    const counted =
      plan.metric.type === 'latest' ? own.filter((e) => Date.parse(e.logged_at) < period.end.getTime()) : inPeriod;
    return { ...base, value: computePeriodValue(plan.metric.type, counted) };
  });
}

/**
 * Mirrors the app's useChecklistState: item i is checked when the period holds an
 * entry whose id is the stable id for (metric, i, period start). The period start
 * must be the exact instant the device computed, which is why periods use USER_TZ.
 */
function checklistState(metric: MetricRow, period: PeriodWindow, entries: LogEntryRow[]) {
  const ids = new Set(entries.map((e) => e.id));
  const items = (Array.isArray(metric.checklist_items) ? metric.checklist_items : []).map((label, i) => ({
    label,
    checked: ids.has(stableChecklistItemId(metric.id, i, period.start)),
  }));
  return { value: items.filter((item) => item.checked).length, total: items.length, items };
}

// Checklist ticks are keyed to the start of the metric's own period, so they can't be split by day.
function bucketSize(metric: MetricRow, granularity: Granularity): BucketSize {
  return granularity === 'day' && metric.type !== 'checklist' ? 'daily' : metric.timeframe;
}

function reportedPeriods(metric: MetricRow, size: BucketSize, window: TimeWindow, tz: string): PeriodWindow[] {
  const createdAt = Date.parse(metric.created_at);
  return periodsOverlapping(size, window.from, window.to, tz).filter(
    (p) => p.end.getTime() > createdAt
  );
}
