import type { CatId, ControlMode } from './game/types';

const KEYS = {
  BEST_SCORE: 'ccc_best_score_v1',
  CAT_ID: 'ccc_cat_id_v1',
  MUTED: 'ccc_muted_v1',
  // v1 also stored automatic fallbacks, so only trust explicit choices from v2.
  CONTROL_MODE: 'ccc_control_mode_v2',
  THEME: 'ccc_theme_v1',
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
    if (raw === 'touch' || raw === 'motion' || raw === 'both') return raw;
    // Backward compatibility with previously saved 'tilt' (Tilt + Touch)
    if (raw === 'tilt') return 'both';
  } catch {
    // Ignore
  }
  // Default to both (Tilt + Touch) on coarse-pointer (mobile) devices, touch/keys on desktop
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return isTouchDevice ? 'both' : 'touch';
}

export function saveControlMode(mode: ControlMode): void {
  try {
    localStorage.setItem(KEYS.CONTROL_MODE, mode);
  } catch {
    // Ignore
  }
}

export type Theme = 'midnight' | 'snowy';

export function loadTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEYS.THEME);
    if (stored === 'snowy' || stored === 'midnight') return stored;
  } catch { /* Private browsing */ }
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'snowy' : 'midnight';
}

export function saveTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEYS.THEME, theme);
  } catch { /* The theme still works for this session. */ }
}
