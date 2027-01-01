const AMOUNT = /^(?:£\s*)?(\d+|[1-9]\d{0,2}(?:,\d{3})+)?(\.\d*)?$/;

/** A typed amount as a number, or null if it isn't one that can be logged. */
export function parseAmount(
  text: string,
  { allowZero = false }: { allowZero?: boolean } = {}
): number | null {
  const trimmed = text.trim();
  // "£5%" is junk, so only drop the % when there's no £.
  const match = AMOUNT.exec(trimmed.startsWith('£') ? trimmed : trimmed.replace(/\s*%$/, ''));
  if (!match) return null;

  const digits = `${match[1] ?? ''}${match[2] ?? ''}`.replace(/,/g, '');
  if (!/\d/.test(digits)) return null;

  const amount = Number(digits);
  if (!Number.isFinite(amount) || (amount === 0 && !allowZero)) return null;
  return amount;
}
