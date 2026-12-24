export type CatId = 'ollie' | 'ginger' | 'tuxedo' | 'calico';

export type GameMode = 'title' | 'playing' | 'paused' | 'gameover';

export type ControlMode = 'tilt' | 'touch';

export type PlatformKind =
  | 'standard'
  | 'moving-h'
  | 'moving-v'
  | 'fragile'
  | 'disappearing';

export type PowerUpKind = 'spring' | 'ornament' | 'jetpack';

export type HazardKind = 'gingerbread' | 'swing-ornament';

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
}

export interface PowerUp {
  kind: PowerUpKind;
  offsetX: number; // relative to platform left
  used: boolean;
  anim: number; // 0..1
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
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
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
  onGameOver?: (score: number, isNewBest: boolean) => void;
}

export interface GameSnapshot {
  mode: GameMode;
  score: number;
  bestScore: number;
  heightMeters: number;
  catId: CatId;
  isNewBest: boolean;
}
