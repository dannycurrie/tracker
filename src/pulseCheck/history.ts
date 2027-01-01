import { NudgeAction, NudgeState, ScheduledNudge } from './types';

/** A row in the `nudges` table. */
export interface NudgeRow {
  id: string;
  metric_id: string | null;
  goal_id: string | null;
  rule: string;
  facts: Record<string, number | string>;
  message: string;
  actions: string[];
  send_at: string;
  source: string;
  response: NudgeAction | null;
  responded_at: string | null;
}

/** Rows for nudges that have gone out and aren't in the history yet, or whose answer isn't. */
export function unrecordedRows(state: NudgeState, now: Date): NudgeRow[] {
  return state.nudges.filter((n) => !n.recorded && new Date(n.sendAt) <= now).map(toRow);
}

/** Marks a row as recorded, unless the user answered while it was being written. */
export function markRecorded(state: NudgeState, row: NudgeRow): NudgeState {
  return {
    ...state,
    nudges: state.nudges.map((n) =>
      n.id === row.id && (n.respondedAt ?? null) === row.responded_at ? { ...n, recorded: true } : n
    ),
  };
}

function toRow(nudge: ScheduledNudge): NudgeRow {
  return {
    id: nudge.id,
    metric_id: nudge.metricId,
    goal_id: nudge.goalId,
    rule: nudge.rule,
    facts: nudge.facts,
    message: nudge.message,
    actions: nudge.actions,
    send_at: nudge.sendAt,
    source: nudge.source,
    response: nudge.response ?? null,
    responded_at: nudge.respondedAt ?? null,
  };
}
