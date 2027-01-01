import { handleSchedule } from '@vercel/schedules';
import { loadConfig } from '../src/config';
import { formatInZone } from '../src/periods';
import { createClaudeWriter } from '../src/why/claude';
import { topUpWhyMessages } from '../src/why/job';
import { createWhyStore } from '../src/why/store';

// The monthly job. vercel.json schedules it and makes it private, so it has no URL.
export const POST = handleSchedule(async () => {
  const config = loadConfig(process.env);
  if (!config.ok) throw new Error(`Server misconfigured: ${config.problems.join('; ')}`);
  const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!anthropicKey) throw new Error('ANTHROPIC_API_KEY is not set');

  const year = Number(formatInZone(new Date(), config.config.timezone).slice(0, 4));
  const result = await topUpWhyMessages(createWhyStore(config.config), createClaudeWriter(anthropicKey), year);
  console.log(JSON.stringify({ job: 'why-messages', ...result }));
});
