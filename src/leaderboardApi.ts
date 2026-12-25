import type { CatId } from './game/types';
import {
  addLeaderboardEntry,
  loadLeaderboard,
  saveLastPlayerName,
  type LeaderboardEntry,
} from './storage';

const API_URL = '/api/scores';

export async function fetchSharedLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch(API_URL, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    if (Array.isArray(data.entries)) {
      return data.entries;
    }
  } catch {
    // Graceful fallback when running locally or offline
  }
  return loadLeaderboard();
}

export async function submitSharedScore(
  name: string,
  score: number,
  catId: CatId
): Promise<{ entry: LeaderboardEntry; entries: LeaderboardEntry[] }> {
  const cleanName = name.trim().slice(0, 16) || 'Festive Cat';
  saveLastPlayerName(cleanName);

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName, score, catId }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      entry?: LeaderboardEntry;
      entries?: LeaderboardEntry[];
    };
    if (data.entry && Array.isArray(data.entries)) {
      return { entry: data.entry, entries: data.entries };
    }
  } catch {
    // Fallback to localStorage if API is unavailable
  }
  return addLeaderboardEntry(cleanName, score, catId);
}
