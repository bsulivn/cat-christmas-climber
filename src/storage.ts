import type { CatId, ControlMode } from './game/types';

const KEYS = {
  BEST_SCORE: 'ccc_best_score_v1',
  CAT_ID: 'ccc_cat_id_v1',
  MUTED: 'ccc_muted_v1',
  CONTROL_MODE: 'ccc_control_mode_v1',
} as const;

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
