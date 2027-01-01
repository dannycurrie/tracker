import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSupabaseStore } from '../src/store';
import { config } from './helpers';

/** Answers the store's PostgREST requests from `respond` and records their URLs. Nothing leaves the machine. */
function stubSupabase(respond: (url: URL) => unknown[]) {
  const urls: URL[] = [];
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input);
    urls.push(url);
    return new Response(JSON.stringify(respond(url)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  return { store: createSupabaseStore(config), urls };
}

afterEach(() => vi.unstubAllGlobals());

describe('listMetrics', () => {
  it('joins the goal without its why and turns numeric strings into numbers', async () => {
    const goal = { id: 'g', name: 'Build a moon base', year: 2026, display_order: 1 };
    const { store, urls } = stubSupabase(() => [
      { id: 'a', target: '1000.5', quarter_targets: ['100', '300', '600.25'], goal },
      { id: 'b', target: null, quarter_targets: null, goal: null },
    ]);

    expect(await store.listMetrics({ createdBefore: new Date('2026-10-24T00:00:00Z') })).toEqual([
      { id: 'a', target: 1000.5, quarter_targets: [100, 300, 600.25], goal },
      { id: 'b', target: null, quarter_targets: null, goal: null },
    ]);
    const select = urls[0].searchParams.get('select');
    expect(select).toContain('goal:goals!metrics_goal_id_fkey(id,name,year,display_order)');
    expect(select).not.toMatch(/why|\*/);
  });
});

describe('listLogEntries', () => {
  it('pages until an empty page', async () => {
    const pages = [[{ id: '1', value: '2.5' }], [{ id: '2', value: 3 }], []];
    const { store, urls } = stubSupabase(() => pages.shift()!);
    const rows = await store.listLogEntries({ metricIds: ['m'], from: new Date(0), to: new Date(1) });
    expect(rows.map((r) => r.value)).toEqual([2.5, 3]);
    expect(urls.map((u) => u.searchParams.get('offset'))).toEqual(['0', '1000', '2000']);
  });
});

describe('listLastEntriesBefore', () => {
  it('asks for one row per metric, most recent first', async () => {
    const { store, urls } = stubSupabase((url) =>
      url.searchParams.get('metric_id') === 'eq.a' ? [{ id: 'e', metric_id: 'a', value: '0', logged_at: '2026-06-01T08:00:00Z' }] : []
    );
    const rows = await store.listLastEntriesBefore({ metricIds: ['a', 'b'], before: new Date('2026-10-12T00:00:00Z') });

    expect(rows).toEqual([{ id: 'e', metric_id: 'a', value: 0, logged_at: '2026-06-01T08:00:00Z' }]);
    expect(urls).toHaveLength(2);
    for (const { searchParams } of urls) {
      expect(searchParams.get('logged_at')).toBe('lt.2026-10-12T00:00:00.000Z');
      expect(searchParams.get('order')).toBe('logged_at.desc,id.desc');
      expect(searchParams.get('limit')).toBe('1');
    }
  });
});
