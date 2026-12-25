import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSharedLeaderboard, scoresUrl, submitSharedScore } from './leaderboardApi';
import { loadLastPlayerName } from './storage';
import { onRequestPost } from '../functions/api/scores';

afterEach(() => vi.unstubAllGlobals());

describe('global scoreboard', () => {
  it('routes static builds to the Cloudflare board and isolates localhost', () => {
    const shared = 'https://cat-christmas-climber.pages.dev/api/scores';
    expect(scoresUrl('bsulivn.github.io', '')).toBe(shared);
    expect(scoresUrl('mac.example.ts.net', '8452')).toBe(shared);
    expect(scoresUrl('cat-christmas-climber.pages.dev', '')).toBe('/api/scores');
    expect(scoresUrl('localhost', '8789')).toBe('/api/scores');
  });

  it('surfaces a failed post so it can be retried with the same run ID', async () => {
    vi.stubGlobal('location', new URL('https://bsulivn.github.io/cat-christmas-climber/'));
    const entry = { name: 'Ollie', score: 52, catId: 'ollie', id: 'same-run' };
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ entry, entries: [entry] }));
    vi.stubGlobal('fetch', fetch);
    const post = () => submitSharedScore('Ollie', 52, 'ollie', entry.id);
    await expect(post()).rejects.toThrow('503');
    await expect(post()).resolves.toEqual({ entry, entries: [entry] });
    expect(fetch.mock.calls[0][1].body).toEqual(fetch.mock.calls[1][1].body);
  });

  it('only persists player name when explicitly saving, not on fallback auto-post', async () => {
    const prefs = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => prefs.get(k) ?? null,
      setItem: (k: string, v: string) => { prefs.set(k, v); },
    });
    vi.stubGlobal('location', new URL('http://localhost/'));
    const entry = { name: 'Ollie', score: 120, catId: 'ollie', id: '11111111-1111-4111-8111-111111111111', date: 1 };
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json({ entry, entries: [entry] })));

    await submitSharedScore('Ollie', 120, 'ollie', entry.id, false);
    expect(loadLastPlayerName()).toBe('');

    await submitSharedScore('Bob', 120, 'ollie', entry.id, true);
    expect(loadLastPlayerName()).toBe('Bob');
  });

  it('never displays an HTML fallback page as an empty shared board', async () => {
    vi.stubGlobal('location', new URL('http://localhost/'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html></html>')));
    await expect(fetchSharedLeaderboard()).rejects.toThrow();
  });

  it('supports idempotent retries and in-place name updates by run id in the scores function', async () => {
    const store = new Map<string, string>();
    const put = vi.fn(async (key: string, val: string) => { store.set(key, val); });
    const get = vi.fn(async (key: string) => store.get(key) ?? null);
    const env = { LEADERBOARD: { get, put } };
    const runId = '11111111-1111-4111-8111-111111111111';

    const post = (body: object) =>
      onRequestPost({
        request: new Request('https://cat-christmas-climber.pages.dev/api/scores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
        env,
      } as never);

    // 1. Auto-post creates the entry
    const res1 = await post({ id: runId, name: 'Ollie', score: 340, catId: 'ollie' });
    expect(res1.status).toBe(201);
    const data1 = await res1.json() as { entry: { id: string; name: string; score: number }; entries: unknown[] };
    expect(data1.entry.id).toBe(runId);
    expect(data1.entry.name).toBe('Ollie');
    expect(data1.entries).toHaveLength(1);
    expect(put).toHaveBeenCalledTimes(1);

    // 2. Identical retry is idempotent and does not write KV again
    const res2 = await post({ id: runId, name: 'Ollie', score: 340, catId: 'ollie' });
    expect(res2.status).toBe(200);
    expect(put).toHaveBeenCalledTimes(1);

    // 3. Name update with same runId updates name in place without duplicating or changing score
    const res3 = await post({ id: runId, name: 'Bob', score: 99999, catId: 'ollie' });
    expect(res3.status).toBe(200);
    const data3 = await res3.json() as { entry: { id: string; name: string; score: number }; entries: Array<{ id: string; name: string; score: number }> };
    expect(data3.entry.name).toBe('Bob');
    expect(data3.entry.score).toBe(340);
    expect(data3.entries).toHaveLength(1);
    expect(data3.entries[0].name).toBe('Bob');
    expect(put).toHaveBeenCalledTimes(2);
  });
});
