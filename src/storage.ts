import type { CatId, ControlMode } from './game/types';

const KEYS = {
  BEST_SCORE: 'ccc_best_score_v1',
  CAT_ID: 'ccc_cat_id_v1',
  MUTED: 'ccc_muted_v1',
  CONTROL_MODE: 'ccc_control_mode_v1',
  LEADERBOARD: 'ccc_leaderboard_v1',
  PLAYER_NAME: 'ccc_player_name_v1',
} as const;

export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
  catId: CatId;
  date: number;
}

const MAX_LEADERBOARD_ENTRIES = 10;

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(KEYS.LEADERBOARD);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is LeaderboardEntry =>
          e &&
          typeof e.id === 'string' &&
          typeof e.name === 'string' &&
          typeof e.score === 'number' &&
          Number.isFinite(e.score)
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_LEADERBOARD_ENTRIES);
  } catch {
    return [];
  }
}

export function addLeaderboardEntry(
  rawName: string,
  score: number,
  catId: CatId
): { entry: LeaderboardEntry; entries: LeaderboardEntry[] } {
  const cleanName = rawName.trim().slice(0, 16) || 'Festive Cat';
  saveLastPlayerName(cleanName);

  const entry: LeaderboardEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: cleanName,
    score: Math.max(0, Math.floor(score)),
    catId,
    date: Date.now(),
  };

  const entries = [...loadLeaderboard(), entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_LEADERBOARD_ENTRIES);

  try {
    localStorage.setItem(KEYS.LEADERBOARD, JSON.stringify(entries));
  } catch {
    // Ignore storage errors
  }

  return { entry, entries };
}

export function loadLastPlayerName(): string {
  try {
    return localStorage.getItem(KEYS.PLAYER_NAME) ?? '';
  } catch {
    return '';
  }
}

export function saveLastPlayerName(name: string): void {
  try {
    localStorage.setItem(KEYS.PLAYER_NAME, name.trim().slice(0, 16));
  } catch {
    // Ignore
  }
}

export function loadBestScore(): number {
  try {
    const raw = localStorage.getItem(KEYS.BEST_SCORE);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveBestScore(score: number): void {
  try {
    localStorage.setItem(KEYS.BEST_SCORE, String(Math.max(0, Math.floor(score))));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function loadSelectedCat(): CatId {
  try {
    const raw = localStorage.getItem(KEYS.CAT_ID);
    if (raw === 'ollie' || raw === 'ginger' || raw === 'tuxedo' || raw === 'calico') {
      return raw;
    }
  } catch {
    // Ignore
  }
  return 'ollie';
}

export function saveSelectedCat(catId: CatId): void {
  try {
    localStorage.setItem(KEYS.CAT_ID, catId);
  } catch {
    // Ignore
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(KEYS.MUTED) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(KEYS.MUTED, muted ? '1' : '0');
  } catch {
    // Ignore
  }
}

export function loadControlMode(): ControlMode {
  try {
    const raw = localStorage.getItem(KEYS.CONTROL_MODE);
    if (raw === 'tilt' || raw === 'touch') return raw;
  } catch {
    // Ignore
  }
  // Default to tilt on coarse-pointer (mobile) devices, touch/keys on desktop
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return isTouchDevice ? 'tilt' : 'touch';
}

export function saveControlMode(mode: ControlMode): void {
  try {
    localStorage.setItem(KEYS.CONTROL_MODE, mode);
  } catch {
    // Ignore
  }
}
