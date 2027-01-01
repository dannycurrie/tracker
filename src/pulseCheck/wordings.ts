/** The wording after the most recent one, so the same one is never used twice in a row. */
export function nextWording(count: number, earlier: { sendAt: string; wording: number }[]): number {
  if (earlier.length === 0) return 0;
  const last = earlier.reduce((a, b) => (b.sendAt >= a.sendAt ? b : a));
  return (last.wording + 1) % count;
}
