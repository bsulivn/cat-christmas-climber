export const WORLD_WIDTH = 400;
export const DEFAULT_VIEW_HEIGHT = 700;

/** Overall gameplay pace multiplier (0.85 = 15% gentler pace, preserving exact jump heights v^2 / 2g). */
export const GAME_SPEED_SCALE = 0.85;

export const GRAVITY = 1480 * GAME_SPEED_SCALE * GAME_SPEED_SCALE; // 1069.3 px / s^2
export const MAX_FALL_SPEED = 980 * GAME_SPEED_SCALE; // 833 px / s

export const BOUNCE_VELOCITY = -690 * GAME_SPEED_SCALE; // ~160.8px exact jump height
export const SPRING_VELOCITY = -1120 * GAME_SPEED_SCALE; // ~423.8px exact jump height
export const ORNAMENT_VELOCITY = -940 * GAME_SPEED_SCALE; // ~298.5px exact jump height
export const STOMP_VELOCITY = -760 * GAME_SPEED_SCALE;
export const JETPACK_VELOCITY = -980 * GAME_SPEED_SCALE;
export const JETPACK_DURATION = 2.35 / GAME_SPEED_SCALE; // ~2.76s (exact same climb distance)

export const PLAYER_WIDTH = 42;
export const PLAYER_HEIGHT = 48;
export const PLAYER_MAX_SPEED_X = 324; // ~10% gentler top speed for snappy horizontal control
export const PLAYER_ACCEL_X = 2300;
export const PLAYER_FRICTION_X = 10.5;

export const PLATFORM_WIDTH = 74;
export const PLATFORM_HEIGHT = 16;

export const HAZARD_MIN_SCORE = 1500;
export const SCORE_PER_PIXEL = 0.5;
export const STOMP_BONUS_SCORE = 150;
export const SPRING_BONUS_SCORE = 50;
export const ORNAMENT_BONUS_SCORE = 40;
export const JETPACK_BONUS_SCORE = 100;

export interface CatProfile {
  id: 'ollie' | 'ginger' | 'tuxedo' | 'calico';
  name: string;
  tagline: string;
  furPrimary: string;
  furSecondary: string;
  furAccent: string;
  eyeColor: string;
  collarColor: string;
  noseColor: string;
}

export const CAT_PROFILES: readonly CatProfile[] = [
  {
    id: 'ollie',
    name: 'Ollie',
    tagline: 'Festive black cat',
    furPrimary: '#242329',
    furSecondary: '#36343e',
    furAccent: '#18171c',
    eyeColor: '#f5c43d',
    collarColor: '#d93838',
    noseColor: '#e88b9c',
  },
  {
    id: 'ginger',
    name: 'Lil’ Son',
    tagline: 'Cozy orange cat',
    furPrimary: '#e38a3b',
    furSecondary: '#e38a3b',
    furAccent: '#e38a3b',
    eyeColor: '#5ea352',
    collarColor: '#2d7a4f',
    noseColor: '#d97a7a',
  },
  {
    id: 'tuxedo',
    name: 'Mia',
    tagline: 'Dapper climber',
    furPrimary: '#262830',
    furSecondary: '#f7f5f0',
    furAccent: '#1a1b21',
    eyeColor: '#69b4e6',
    collarColor: '#c92a2a',
    noseColor: '#e895a4',
  },
  {
    id: 'calico',
    name: 'Miss Meow',
    tagline: 'Patchwork luck',
    furPrimary: '#f7f2e8',
    furSecondary: '#df7b33',
    furAccent: '#2e2b33',
    eyeColor: '#e0a938',
    collarColor: '#3b82c4',
    noseColor: '#e88f9e',
  },
] as const;
