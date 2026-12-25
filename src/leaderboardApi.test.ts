import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchSharedLeaderboard, scoresUrl, submitSharedScore } from './leaderboardApi';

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

  it('never displays an HTML fallback page as an empty shared board', async () => {
    vi.stubGlobal('location', new URL('http://localhost/'));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html></html>')));
    await expect(fetchSharedLeaderboard()).rejects.toThrow();
  });
});
