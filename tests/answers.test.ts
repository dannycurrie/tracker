import { describe, expect, it } from 'vitest';
import { applyAnswer, applyEntryLogged, NudgeAnswer } from '../src/pulseCheck/answers';
import { FollowUp, NudgeState } from '../src/pulseCheck/types';
import { metric, nudge, plan, state, summarise } from './helpers';

const sent = nudge('reading', 'nothing_yet', '2026-10-14T17:30');

function answer(
  now: string,
  overrides: Partial<NudgeAnswer> = {},
  from: NudgeState = state({ nudges: [sent] })
) {
  const given: NudgeAnswer = {
    nudgeId: sent.id,
    metricId: 'reading',
    metricName: 'Reading',
    rule: 'nothing_yet',
    action: 'yes',
    ...overrides,
  };
  return applyAnswer(from, given, new Date(now));
}

const local = (time: string) => new Date(time).toISOString();

describe('applyAnswer: yes', () => {
  it('follows up at 21:00 tonight for a Nothing yet nudge', () => {
    const { state: after, followUp } = answer('2026-10-14T18:00');
    expect(followUp?.sendAt).toBe(local('2026-10-14T21:00'));
    expect(followUp?.message).toContain('Reading');
    expect(after.followUps).toEqual([followUp]);
  });

  it('follows up at 21:00 tomorrow for a Stalled nudge, even when answered after 21:00', () => {
    for (const now of ['2026-10-14T18:00', '2026-10-14T22:00']) {
      expect(answer(now, { rule: 'stalled' }).followUp?.sendAt).toBe(local('2026-10-15T21:00'));
    }
  });

  it('keeps to 21:00 local time when the clocks change overnight', () => {
    const { followUp } = answer('2026-10-24T18:00', { rule: 'stalled' });
    expect(followUp?.sendAt).toBe('2026-10-25T21:00:00.000Z');
  });

  it('skips tonight’s follow-up from 21:00, but still records the answer', () => {
    expect(answer('2026-10-14T20:59').followUp).not.toBeNull();
    const { state: after, followUp } = answer('2026-10-14T21:00');
    expect(followUp).toBeNull();
    expect(after.followUps).toEqual([]);
    expect(after.nudges[0]).toMatchObject({ response: 'yes', recorded: false });
  });

  it('keeps one pending follow-up per metric', () => {
    const first = answer('2026-10-14T18:00', { rule: 'stalled' }).state;
    const second = answer('2026-10-15T18:00', { nudgeId: 'next' }, first).state;
    expect(second.followUps.map((f) => f.nudgeId)).toEqual(['next']);
    const other = answer('2026-10-15T18:00', { metricId: 'homework' }, first).state;
    expect(other.followUps).toHaveLength(2);
  });

  it('never repeats the previous follow-up wording', () => {
    let current = state();
    const messages: string[] = [];
    for (let day = 12; day <= 18; day++) {
      const result = answer(`2026-10-${day}T18:00`, {}, current);
      current = result.state;
      messages.push(result.followUp!.message);
    }
    expect(new Set(messages).size).toBeGreaterThanOrEqual(4);
    messages.slice(1).forEach((message, i) => expect(message).not.toBe(messages[i]));
  });

  it('leaves the next day’s nudge in place', () => {
    const { state: after } = answer('2026-10-14T18:00');
    expect(summarise(plan({ now: '2026-10-14T18:00', state: after }))[0]).toBe(
      'Thu 15 17:30 reading nothing_yet'
    );
  });
});

describe('applyAnswer: not this week', () => {
  const homework = metric({ id: 'homework', name: 'Homework', display_order: 1 });

  it('silences only that metric, until Monday 00:00', () => {
    const { state: after, followUp } = answer('2026-10-14T18:00', { action: 'not_this_week' });
    expect(followUp).toBeNull();
    expect(after.silences).toEqual({ reading: local('2026-10-19T00:00') });
    const planned = plan({
      now: '2026-10-14T18:00',
      metrics: [metric(), homework],
      state: after,
    });
    expect(planned.map((n) => n.metricId)).toEqual([
      'homework',
      'homework',
      'homework',
      'homework',
    ]);
  });

  it('lets the metric be nudged again the next week', () => {
    const { state: after } = answer('2026-10-16T18:00', { action: 'not_this_week' });
    expect(summarise(plan({ now: '2026-10-16T18:00', state: after }))).toEqual([
      'Wed 21 17:30 reading nothing_yet',
      'Thu 22 17:30 reading nothing_yet',
    ]);
  });

  it('drops the metric’s pending follow-up', () => {
    const yes = answer('2026-10-14T18:00', { rule: 'stalled' }).state;
    expect(answer('2026-10-15T18:00', { action: 'not_this_week' }, yes).state.followUps).toEqual(
      []
    );
  });
});

describe('applyEntryLogged', () => {
  const pending = answer('2026-10-14T18:00').state;
  const log = (metricId: string, loggedAt: string, now = loggedAt): FollowUp[] =>
    applyEntryLogged(pending, { metricId, loggedAt: local(loggedAt) }, new Date(now)).followUps;

  it('cancels the metric’s pending follow-up', () => {
    expect(log('reading', '2026-10-14T19:00')).toEqual([]);
  });

  it('ignores other metrics, and entries from before the answer', () => {
    expect(log('homework', '2026-10-14T19:00')).toHaveLength(1);
    expect(log('reading', '2026-10-14T08:00', '2026-10-14T19:00')).toHaveLength(1);
  });

  it('keeps one that has gone out, for the wording rotation', () => {
    expect(log('reading', '2026-10-14T21:30')).toHaveLength(1);
  });
});
