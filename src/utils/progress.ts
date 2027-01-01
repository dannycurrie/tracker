import { Metric } from '../types';
import { isSummed } from '../pulseCheck/summed';
import { formatValue } from './formatValue';

export interface Progress {
  /** The value, and the target if there is one: "£350 of £1,000". */
  text: string;
  /** How full the bar is, from 0 to 1. Null without a target, when there's no bar. */
  filled: number | null;
  /** Where the marker sits on the bar, from 0 to 1. */
  marker: number | null;
  /** What the marker asks for, while the value is below it. */
  note: string | null;
}

const QUARTER_ENDS = ['March', 'June', 'September'];
const DAY_MS = 86_400_000;

/** A metric's progress towards its target. A null value means nothing logged, or not loaded. */
export function getProgress(metric: Metric, value: number | null, now: Date = new Date()): Progress {
  const target = metric.target ?? 0;
  if (!(target > 0) || metric.type === 'checklist') {
    return {
      text: value === null ? '—' : formatValue(metric, value),
      filled: null,
      marker: null,
      note: null,
    };
  }

  const checkpoint = getCheckpoint(metric, target, now);
  const isBelow = checkpoint !== null && value !== null && value < checkpoint.due;
  return {
    text: `${value === null ? '—' : formatPart(metric, value)} of ${formatValue(metric, target)}`,
    filled: toShare(value ?? 0, target),
    marker: checkpoint && toShare(checkpoint.at, target),
    note: isBelow ? checkpoint.note : null,
  };
}

interface Checkpoint {
  at: number;
  /** The value is below the checkpoint if it's less than this. */
  due: number;
  note: string;
}

function getCheckpoint(metric: Metric, target: number, now: Date): Checkpoint | null {
  if (metric.timeframe !== 'yearly') return null;
  const quarterTargets = metric.quarter_targets?.length === 3 ? metric.quarter_targets : null;

  if (isSummed(metric.type)) {
    const pace = getPace(target, quarterTargets, now);
    const due = Math.floor(pace);
    return { at: pace, due, note: `Behind pace: ${formatValue(metric, due)} due by now` };
  }

  // A latest number needn't start the year at zero, so only the targets set for it mean anything.
  const next = quarterTargets?.[quarterOf(now)];
  if (metric.type !== 'latest' || next === undefined) return null;
  const note = `Next: ${formatValue(metric, next)} by the end of ${QUARTER_ENDS[quarterOf(now)]}`;
  return { at: next, due: next, note };
}

/** The running total due by the start of today, moving evenly between the targets either side. */
function getPace(target: number, quarterTargets: number[] | null, now: Date): number {
  const year = now.getFullYear();
  const today = new Date(year, now.getMonth(), now.getDate());
  if (!quarterTargets) {
    return target * shareOfDays(new Date(year, 0, 1), new Date(year + 1, 0, 1), today);
  }

  const quarter = quarterOf(now);
  const totals = [0, ...quarterTargets, target];
  const start = new Date(year, quarter * 3, 1);
  const end = new Date(year, quarter * 3 + 3, 1);
  const from = totals[quarter];
  return from + (totals[quarter + 1] - from) * shareOfDays(start, end, today);
}

function quarterOf(date: Date): number {
  return Math.floor(date.getMonth() / 3);
}

function shareOfDays(start: Date, end: Date, date: Date): number {
  return daysBetween(start, date) / daysBetween(start, end);
}

/** Whole days between two midnights. Rounded because the clocks change. */
function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

function toShare(value: number, target: number): number {
  return Math.min(Math.max(value / target, 0), 1);
}

/** The value without its unit, which the target next to it has, unless it's a £ or % sign. */
function formatPart(metric: Metric, value: number): string {
  if (metric.unit === '£' || metric.unit === '%') return formatValue(metric, value);
  return formatValue({ type: 'latest', timeframe: metric.timeframe, unit: null }, value);
}
