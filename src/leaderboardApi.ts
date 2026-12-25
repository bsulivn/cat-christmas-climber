import type { CatId } from './game/types';
import { saveLastPlayerName, type LeaderboardEntry } from './storage';

// GitHub Pages and the private playtest are static hosts without Pages Functions.
// Local development and Cloudflare previews keep their own isolated API.
export function scoresUrl(hostname: string, port: string): string {
  return hostname === 'bsulivn.github.io' || (hostname.endsWith('.ts.net') && port === '8452')
    ? 'https://cat-christmas-climber.pages.dev/api/scores'
    : '/api/scores';
}

async function requestScores(init: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(scoresUrl(location.hostname, location.port), {
      ...init, cache: 'no-store', signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Score server returned ${res.status}`);
    const data = await res.json() as { entry?: LeaderboardEntry; entries: LeaderboardEntry[] };
    if (!Array.isArray(data.entries)) throw new Error('Invalid leaderboard');
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchSharedLeaderboard(): Promise<LeaderboardEntry[]> {
  return (await requestScores({ headers: { Accept: 'application/json' } })).entries;
}

export async function submitSharedScore(
  name: string,
  score: number,
  catId: CatId,
  id: string,
  persistName = true
) {
  const cleanName = name.trim().slice(0, 16) || 'Festive Cat';
  if (persistName) saveLastPlayerName(cleanName);
  const { entry, entries } = await requestScores({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName, score, catId, id }),
  });
  if (!entry) throw new Error('Score was not confirmed');
  return { entry, entries };
}
