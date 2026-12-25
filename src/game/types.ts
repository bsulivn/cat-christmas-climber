export type CatId = 'ollie' | 'ginger' | 'tuxedo' | 'calico';

export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export type ControlMode = 'touch' | 'motion' | 'both';

export type PlatformKind =
  | 'standard'
  | 'moving-h'
  | 'moving-v'
  | 'fragile'
  | 'disappearing';

export type PowerUpKind = 'spring' | 'ornament' | 'jetpack';

export type HazardKind = 'gingerbread' | 'swing-ornament';

export type DeathCause = 'fall' | 'gingerbread' | 'ornament';

export interface DeathReport {
  cause: DeathCause;
  impactX?: number;
  impactY?: number;
}

export interface Platform {
  id: number;
  x: number; // left edge in world space
  y: number; // top edge in world space (negative = higher up)
  width: number;
  height: number;
  kind: PlatformKind;
  seed: number;
  // Moving platform state
  baseX: number;
  baseY: number;
  moveRange: number;
  moveSpeed: number;
  movePhase: number;
  // State for fragile / disappearing
  broken: boolean;
  fadeAlpha: number;
  bounceAnim: number; // 0..1 compression animation
  powerUp: PowerUp | null;
  // Interpolation & spring-damped motion state
  prevX?: number;
  prevY?: number;
  bounceOffset?: number;
  prevBounceOffset?: number;
  bounceVel?: number;
  prevFadeAlpha?: number;
  breakProgress?: number;
  prevBreakProgress?: number;
}

export interface PowerUp {
  kind: PowerUpKind;
  offsetX: number; // relative to platform left
  used: boolean;
  anim: number; // 0..1
  prevAnim?: number;
}

export interface Hazard {
  id: number;
  kind: HazardKind;
  x: number; // center x
  y: number; // center y
  radius: number;
  baseX: number;
  baseY: number;
  range: number;
  speed: number;
  phase: number;
  seed: number;
  defeated: boolean;
  defeatVy: number;
  // Interpolation & expressive motion state
  prevX?: number;
  prevY?: number;
  rotation?: number;
  prevRotation?: number;
  fadeAlpha?: number;
  prevFadeAlpha?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  shape: 'dot' | 'splinter' | 'star' | 'snow';
  // Interpolation & tailored particle motion
  prevX?: number;
  prevY?: number;
  prevRotation?: number;
  prevAlpha?: number;
  gravity?: number;
  drag?: number;
  scaleFrom?: number;
  scaleTo?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  // Interpolation & elastic motion
  originY?: number;
  prevX?: number;
  prevY?: number;
  prevLife?: number;
}

export interface BoostTrailPoint {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

export interface Player {
  x: number; // center x
  y: number; // feet y (bottom of cat)
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: -1 | 1;
  catId: CatId;
  jetpackTimer: number;
  invincibleTimer: number;
  squash: number; // >0 squash on land, <0 stretch on launch
  pose: 'jump' | 'fall' | 'boost';
  tailPhase: number;
  // Interpolation & secondary animation state
  prevX?: number;
  prevY?: number;
  facingScale?: number;
  prevFacingScale?: number;
  facingVel?: number;
  tilt?: number;
  prevTilt?: number;
  tiltVel?: number;
  squashVel?: number;
  prevSquash?: number;
  fallBlend?: number;
  prevFallBlend?: number;
  boostBlend?: number;
  prevBoostBlend?: number;
}

export interface InputState {
  /** Normalized horizontal steering in [-1, 1] */
  steer: number;
  /** Optional direct target X in world space for smooth touch-drag */
  dragTargetX: number | null;
}

export interface GameEvents {
  onBounce?: () => void;
  onTwigSnap?: () => void;
  onSnowPoof?: () => void;
  onSpring?: () => void;
  onOrnament?: () => void;
  onJetpack?: () => void;
  onStomp?: () => void;
  onHighScore?: () => void;
  onGameOver?: (score: number, isNewBest: boolean, report: DeathReport) => void;
}

export interface GameSnapshot {
  mode: GameMode;
  score: number;
  bestScore: number;
  heightMeters: number;
  catId: CatId;
  isNewBest: boolean;
  deathCause: DeathCause | null;
  deathReport: DeathReport | null;
}
