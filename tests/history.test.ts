import { describe, expect, it } from 'vitest';
import { applyAnswer } from '../src/pulseCheck/answers';
import { markRecorded, unrecordedRows } from '../src/pulseCheck/history';
import { nudge, state } from './helpers';

const sent = nudge('reading', 'nothing_yet', '2026-10-14T17:30');
const pending = nudge('reading', 'nothing_yet', '2026-10-15T17:30');
const now = new Date('2026-10-14T18:00');
const before = state({ nudges: [sent, pending] });
const answered = applyAnswer(
  before,
  {
    nudgeId: sent.id,
    metricId: 'reading',
    metricName: 'Reading',
    rule: 'nothing_yet',
    action: 'yes',
  },
  now
).state;

describe('nudge history', () => {
  it('records nudges that have gone out, with no response, but not pending ones', () => {
    expect(unrecordedRows(before, now)).toMatchObject([
      {
        id: sent.id,
        metric_id: 'reading',
        send_at: sent.sendAt,
        response: null,
        responded_at: null,
      },
    ]);
  });

  it('doesn’t record the same nudge twice', () => {
    const [row] = unrecordedRows(before, now);
    expect(unrecordedRows(markRecorded(before, row), now)).toEqual([]);
  });

  it('records it again, under the same id, once it’s answered', () => {
    expect(unrecordedRows(answered, now)).toMatchObject([
      { id: sent.id, response: 'yes', responded_at: now.toISOString() },
    ]);
  });

  it('keeps an answer that arrives while the unanswered row is being written', () => {
    const [unanswered] = unrecordedRows(before, now);
    expect(unrecordedRows(markRecorded(answered, unanswered), now)).toHaveLength(1);
  });
});
