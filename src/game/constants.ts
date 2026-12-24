export const WORLD_WIDTH = 400;
export const DEFAULT_VIEW_HEIGHT = 700;

export const GRAVITY = 1480; // px / s^2
export const MAX_FALL_SPEED = 980; // px / s

export const BOUNCE_VELOCITY = -690; // ~160px max jump height
export const SPRING_VELOCITY = -1120; // ~424px jump height
export const ORNAMENT_VELOCITY = -940; // ~298px jump height
export const STOMP_VELOCITY = -760;
export const JETPACK_VELOCITY = -980;
export const JETPACK_DURATION = 2.35; // seconds

export const PLAYER_WIDTH = 42;
export const PLAYER_HEIGHT = 48;
export const PLAYER_MAX_SPEED_X = 360;
export const PLAYER_ACCEL_X = 2400;
export const PLAYER_FRICTION_X = 10;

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
    name: 'Ginger Tabby',
    tagline: 'Cozy marmalade',
    furPrimary: '#e38a3b',
    furSecondary: '#c46422',
    furAccent: '#f9d4a6',
    eyeColor: '#5ea352',
    collarColor: '#2d7a4f',
    noseColor: '#d97a7a',
  },
  {
    id: 'tuxedo',
    name: 'Tuxedo',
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
    name: 'Calico',
    tagline: 'Patchwork luck',
    furPrimary: '#f7f2e8',
    furSecondary: '#df7b33',
    furAccent: '#2e2b33',
    eyeColor: '#e0a938',
    collarColor: '#3b82c4',
    noseColor: '#e88f9e',
  },
] as const;
