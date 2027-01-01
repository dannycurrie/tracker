import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WhyMessage } from '../../src/types';
import { createClaudeWriter } from '../src/why/claude';
import { NewWhyMessage, topUpWhyMessages, WhyDraft, WhyGoal, WhyMetric, WhyRequest, WhyStore } from '../src/why/job';
import { findProblem } from '../src/why/rules';

const goal = (id: string, why: string | null = 'because'): WhyGoal => ({ id, name: `Goal ${id}`, why });
const metric = (id: string, goalId: string, overrides: Partial<WhyMetric> = {}): WhyMetric => ({
  id, name: `Metric ${id}`, type: 'timed', timeframe: 'weekly', status: 'active', unit: null, goal_id: goalId, ...overrides,
});
const stored = (id: string, goalId: string, overrides: Partial<WhyMessage> = {}): WhyMessage => ({
  id, goal_id: goalId, why: 'because', kind: 'any_time', metric_id: null, message: `Stored ${'abcdefgh'[Number(id)]}.`,
  created_at: '2027-01-01T06:00:00Z', sent_at: null, ...overrides,
});

function setup(goals: WhyGoal[], metrics: WhyMetric[] = [], messages: WhyMessage[] = []) {
  const added: NewWhyMessage[] = [];
  const removed: string[] = [];
  const requests: WhyRequest[][] = [];
  const store: WhyStore = {
    listGoals: async () => goals,
    listMetrics: async () => metrics,
    listMessages: async () => messages,
    addMessages: async (m) => void added.push(...m),
    removeMessages: async (ids) => void removed.push(...ids),
  };
  const run = (drafts: WhyDraft[] = []) =>
    topUpWhyMessages(store, async (r) => { requests.push(r); return drafts; }, 2027);
  return { run, added, removed, requests, store };
}
const draft = (message: string, overrides: Partial<WhyDraft> = {}): WhyDraft =>
  ({ request: 0, kind: 'any_time', metric: null, message, ...overrides });

describe('topping up', () => {
  it('asks for two of each kind, or four for any time if no metric can show progress', async () => {
    const t = setup([goal('a'), goal('b')], [metric('1', 'a'), metric('2', 'b', { unit: '£', type: 'cumulative' })]);
    await t.run();
    expect(t.requests[0]).toEqual([
      { goal: 'Goal a', why: 'because', metrics: ['Metric 1'], earlierMessages: [], anyTime: 2, recentProgress: 2 },
      { goal: 'Goal b', why: 'because', metrics: [], earlierMessages: [], anyTime: 4, recentProgress: 0 },
    ]);
  });

  it('counts only unused messages, but tells Claude about all of them', async () => {
    const t = setup([goal('a')], [], [stored('0', 'a'), stored('1', 'a', { sent_at: '2027-01-04T08:00:00Z' })]);
    await t.run();
    expect(t.requests[0][0]).toMatchObject({ anyTime: 3, earlierMessages: ['Stored a.', 'Stored b.'] });
  });

  it("doesn't call Claude when every goal is stocked or has no reason", async () => {
    const t = setup([goal('a'), goal('b', null), goal('c', '  ')], [], ['0', '1', '2', '3'].map((id) => stored(id, 'a')));
    expect(await t.run()).toEqual({ added: 0, removed: 0, rejected: [] });
    expect(t.requests).toEqual([]);
  });

  it('replaces unused messages when the reason changes, and keeps sent ones', async () => {
    const sent = stored('1', 'a', { sent_at: '2027-01-04T08:00:00Z' });
    const t = setup([goal('a', 'a new reason')], [], [stored('0', 'a'), sent]);
    await t.run([draft('Something new.')]);
    expect(t.requests[0][0].anyTime).toBe(4);
    expect(t.added).toMatchObject([{ why: 'a new reason', message: 'Something new.' }]);
    expect(t.removed).toEqual(['0']);
  });

  it('replaces unused messages whose metric can no longer show progress', async () => {
    const t = setup([goal('a')], [metric('1', 'a', { status: 'inactive' })],
      [stored('0', 'a', { kind: 'recent_progress', metric_id: '1' })]);
    await t.run();
    expect(t.removed).toEqual(['0']);
  });

  it('removes nothing if Claude fails', async () => {
    const t = setup([goal('a', 'a new reason')], [], [stored('0', 'a')]);
    await expect(topUpWhyMessages(t.store, async () => { throw new Error('down'); }, 2027)).rejects.toThrow('down');
    expect(t.removed).toEqual([]);
  });
});

describe('checking drafts', () => {
  it('stores good ones with their goal, reason and metric', async () => {
    const t = setup([goal('a')], [metric('1', 'a')]);
    const result = await t.run([
      draft(' It keeps you sharp. '),
      draft('Metric 1 last week: {amount}. It keeps you sharp.', { kind: 'recent_progress', metric: 'Metric 1' }),
    ]);
    expect(result).toEqual({ added: 2, removed: 0, rejected: [] });
    expect(t.added).toEqual([
      { goal_id: 'a', why: 'because', kind: 'any_time', metric_id: null, message: 'It keeps you sharp.' },
      { goal_id: 'a', why: 'because', kind: 'recent_progress', metric_id: '1', message: 'Metric 1 last week: {amount}. It keeps you sharp.' },
    ]);
  });

  it('throws away repeats, extras, and unknown goals or metrics', async () => {
    const t = setup([goal('a')], [metric('1', 'a')], [stored('0', 'a')]);
    const result = await t.run([
      draft('STORED A'),
      draft('New one.'),
      draft('One too many.'),
      draft('Wrong goal.', { request: 5 }),
      draft('Last week went well.', { kind: 'recent_progress', metric: 'Metric 9' }),
    ]);
    expect(t.added.map((m) => m.message)).toEqual(['New one.']);
    expect(result.rejected).toEqual(['repeats an earlier message', 'more than asked for', 'unknown goal', 'unknown metric']);
  });

  const check = (message: string, kind: WhyDraft['kind'] = 'any_time', why = 'because') =>
    findProblem({ kind, message }, { why, metrics: ['10k runs'] });

  it.each([
    ['Well done!', 'exclamation mark'],
    ['One. Another. A third.', 'more than two sentences'],
    ['x'.repeat(201), 'too long'],
    ['It saves you 5 hours.', 'figure'],
    ['It saves you three hours.', 'figure'],
    ['Last week was good.', 'claims effort'],
    ['The work you are doing will pay off.', 'claims effort'],
    ['You’ve been at it and it shows.', 'claims effort'],
    ['It matters {amount}.', 'unexpected placeholder'],
    ['It matters to {name}.', 'unexpected placeholder'],
    ['', 'empty'],
  ])('rejects "%s"', (message, problem) => expect(check(message)).toBe(problem));

  it('accepts numbers that are the user’s own', () => {
    expect(check('Time with your two children is what lasts.', 'any_time', 'My two children')).toBeNull();
    expect(check('10k runs last week: {amount}. They keep you well.', 'recent_progress')).toBeNull();
  });

  it('needs a progress message to say last week', () => {
    expect(check('You read {amount}.', 'recent_progress')).toBe('does not say last week');
  });
});

describe('the request to Claude', () => {
  let server: Server;
  afterEach(() => { vi.unstubAllEnvs(); server.close(); });

  async function ask(reply: object) {
    const bodies: Record<string, unknown>[] = [];
    server = createServer((req, res) => {
      let raw = '';
      req.on('data', (c) => (raw += c)).on('end', () => {
        bodies.push(JSON.parse(raw));
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ id: 'msg', type: 'message', role: 'assistant', model: 'claude-opus-5-5',
          usage: { input_tokens: 1, output_tokens: 1 }, ...reply }));
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    vi.stubEnv('ANTHROPIC_BASE_URL', `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    const write = createClaudeWriter('test-key');
    const request: WhyRequest = { goal: 'Goal a', why: 'because', metrics: ['Metric 1'], earlierMessages: ['Old.'], anyTime: 1, recentProgress: 0 };
    return { bodies, result: write([request]) };
  }

  it('sends only names, the reason and earlier messages, and reads the reply', async () => {
    const text = JSON.stringify({ messages: [{ goal: 1, kind: 'any_time', metric: null, message: 'Hello.' }] });
    const { bodies, result } = await ask({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });
    expect(await result).toEqual([{ request: 0, kind: 'any_time', metric: null, message: 'Hello.' }]);

    expect(bodies[0]).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default' });
    const [{ content }] = bodies[0].messages as { content: string }[];
    expect(JSON.parse(content.slice(content.indexOf('[')))).toEqual([{
      number: 1, goal: 'Goal a', reason: 'because', metrics_for_recent_progress: ['Metric 1'],
      earlier_messages: ['Old.'], write: { any_time: 1, recent_progress: 0 },
    }]);
  });

  it('fails if Claude declines', async () => {
    const { result } = await ask({ stop_reason: 'refusal', content: [] });
    await expect(result).rejects.toThrow('refusal');
  });
});
