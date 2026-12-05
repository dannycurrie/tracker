// A pomodoro is one complete 25-minute stretch within a timer session.
// See GLOSSARY.md and docs/adr/0001-pomodoro-entries-store-count.md.
export const POMODORO_MS = 25 * 60_000;

/** Complete pomodoros in a session of `elapsedMs`. Partial time doesn't count. */
export function countPomodoros(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return Math.floor(elapsedMs / POMODORO_MS);
}

/** Milliseconds left until the next pomodoro completes. */
export function msToNextPomodoro(elapsedMs: number): number {
  return POMODORO_MS - (Math.max(0, elapsedMs) % POMODORO_MS);
}

export function formatPomodoros(count: number): string {
  return `${count} ${count === 1 ? 'pomodoro' : 'pomodoros'}`;
}
