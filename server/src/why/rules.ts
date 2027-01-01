import type { WhyDraft, WhyRequest } from './job';

export const AMOUNT = '{amount}';
/** About what an iPhone's lock screen shows before cutting a message short. */
export const MAX_LENGTH = 200;

const NUMBER_WORDS =
  /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|twenty|thirty|forty|fifty|hundred|thousand|million|once|twice|half|double|triple)\b/gi;
const CLAIMS_EFFORT =
  /\b(this week|last week|this month|last month|lately|recent(ly)?|yesterday|so far|you(['’]ve| have) (been|logged|done|made|kept|put)|you(['’]re| are) (doing|making|building|putting|showing))\b/i;

/** The first rule a draft breaks, or null. These back up the prompt, which says the same. */
export function findProblem(
  { kind, message }: Pick<WhyDraft, 'kind' | 'message'>,
  { why, metrics }: Pick<WhyRequest, 'why' | 'metrics'>
): string | null {
  const text = message.trim();
  if (!text) return 'empty';
  if (text.length > MAX_LENGTH) return 'too long';
  if (text.includes('!')) return 'exclamation mark';
  if (countSentences(text) > 2) return 'more than two sentences';

  const withoutAmount = text.replace(AMOUNT, '');
  if (/[{}]/.test(withoutAmount)) return 'unexpected placeholder';

  // Names and reasons can hold numbers of their own.
  const withoutNames = metrics.reduce((t, name) => t.split(name).join(''), withoutAmount);
  if (/\d/.test(withoutNames)) return 'figure';
  const known = new Set(why.toLowerCase().match(/[a-z]+/g));
  const invented = (withoutNames.match(NUMBER_WORDS) ?? []).some((w) => !known.has(w.toLowerCase()));
  if (invented) return 'figure';

  if (kind === 'recent_progress') return /\blast week\b/i.test(text) ? null : 'does not say last week';
  if (text.includes(AMOUNT)) return 'unexpected placeholder';
  return CLAIMS_EFFORT.test(text) ? 'claims effort' : null;
}

function countSentences(text: string): number {
  return text.split(/[.?…]+(?:\s+|$)/).filter((s) => s.trim()).length;
}
