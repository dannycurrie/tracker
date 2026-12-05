import { describe, expect, it } from 'vitest';
import { countPomodoros, formatPomodoros, msToNextPomodoro, POMODORO_MS } from '../../src/utils/pomodoro';

// The app has no test runner; this shared helper is tested here, like
// src/utils/checklist.ts is in aggregate.test.ts.
const MIN = 60_000;

describe('countPomodoros', () => {
  it.each([
    [0, 0],
    [17 * MIN, 0],
    [POMODORO_MS - 1, 0],
    [25 * MIN, 1],
    [32 * MIN, 1],
    [50 * MIN - 1000, 1],
    [50 * MIN, 2],
    [92 * MIN, 3],
    [8.5 * 60 * MIN, 20],
  ])('%i ms → %i', (ms, expected) => {
    expect(countPomodoros(ms)).toBe(expected);
  });

  it('returns 0 for negative or non-finite input', () => {
    expect(countPomodoros(-5 * MIN)).toBe(0);
    expect(countPomodoros(Number.NaN)).toBe(0);
  });
});

describe('msToNextPomodoro', () => {
  it('counts down within the current pomodoro', () => {
    expect(msToNextPomodoro(0)).toBe(POMODORO_MS);
    expect(msToNextPomodoro(32 * MIN + 10_000)).toBe(17 * MIN + 50_000);
    expect(msToNextPomodoro(25 * MIN)).toBe(POMODORO_MS);
  });
});

describe('formatPomodoros', () => {
  it('pluralises', () => {
    expect(formatPomodoros(0)).toBe('0 pomodoros');
    expect(formatPomodoros(1)).toBe('1 pomodoro');
    expect(formatPomodoros(6)).toBe('6 pomodoros');
  });
});
