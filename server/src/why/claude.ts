import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import type { WhyRequest, WriteMessages } from './job';
import { AMOUNT, MAX_LENGTH } from './rules';

const Reply = z.object({
  messages: z.array(
    z.object({
      goal: z.number().int().describe('The `number` of the goal'),
      kind: z.enum(['any_time', 'recent_progress']),
      metric: z.string().nullable().describe('For recent_progress, the metric, exactly as given. Otherwise null'),
      message: z.string(),
    })
  ),
});

const SYSTEM = `You write short notifications for one person's private goal tracker. Each one reminds them why a goal matters to them, in connection with the reason they wrote when they set it. Other notifications ask them to act. These explain why acting is worth it.

Each message arrives on a phone's lock screen on a Monday morning, on its own, weeks apart from the others. It has to make sense without anything around it.

Work only from the reason they wrote. You can rephrase it, or follow it through to what it leads to, but don't give them a motive they didn't express.

There are two kinds of message:

- any_time: may be sent when they've done nothing towards the goal for weeks. Don't say or imply that they've been working on it.
- recent_progress: only sent if they logged something against one particular metric last week. Mention that metric's progress, say "last week", and link it to the reason. You can write ${AMOUNT} once, and the app replaces it with last week's total. The total can read "twice", "3 times", "45 minutes", "1 hour 5 minutes" or "3 pomodoros", and you won't know which, so the sentence has to read well with any of them. Putting it after a colon works: "Reading last week: ${AMOUNT}." You don't have to use it.

Write one or two sentences, under ${MAX_LENGTH - 40} characters in all. Be direct and specific to this person's reason, in plain British English, and address them as "you". Don't use exclamation marks, emoji, generic motivational phrases, or any figures or number words of your own.

Make each message differ from the others and from the earlier ones for that goal in what it says, not only in its wording.

Examples of the tone, for made-up goals:
- any_time: "Keeping your thinking sharp makes you more effective at work, and keeps the work interesting for longer."
- recent_progress: "Deep work last week: ${AMOUNT}. This is the thinking that keeps you valuable."`;

/** Writes the messages in one request. Throws if Claude declines or the reply can't be used. */
export function createClaudeWriter(apiKey: string): WriteMessages {
  const client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 1 });

  return async (requests) => {
    const response = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(Reply) },
      system: SYSTEM,
      messages: [{ role: 'user', content: describeRequests(requests) }],
    });

    if (response.stop_reason !== 'end_turn' || !response.parsed_output) {
      throw new Error(`Claude wrote no messages (stop reason: ${response.stop_reason})`);
    }
    return response.parsed_output.messages.map(({ goal, ...draft }) => ({ ...draft, request: goal - 1 }));
  };
}

/** Everything about the user that leaves the server for Claude. */
export function describeRequests(requests: WhyRequest[]): string {
  const goals = requests.map((r, i) => ({
    number: i + 1,
    goal: r.goal,
    reason: r.why,
    metrics_for_recent_progress: r.metrics,
    earlier_messages: r.earlierMessages,
    write: { any_time: r.anyTime, recent_progress: r.recentProgress },
  }));
  return `Write the number of messages of each kind that each goal asks for.\n\n${JSON.stringify(goals, null, 2)}`;
}
