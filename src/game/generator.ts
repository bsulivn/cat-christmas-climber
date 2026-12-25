import {
  GAME_SPEED_SCALE,
  HAZARD_MIN_SCORE,
  PLATFORM_HEIGHT,
  PLATFORM_WIDTH,
  SCORE_PER_PIXEL,
  WORLD_WIDTH,
} from './constants';
import type {
  Hazard,
  HazardKind,
  Platform,
  PlatformKind,
  PowerUp,
  PowerUpKind,
} from './types';

export interface GeneratorState {
  nextId: number;
  highestY: number;
  lastSafeY: number;
  lastHazardY: number;
}

export function createGeneratorState(startY: number): GeneratorState {
  return {
    nextId: 1,
    highestY: startY,
    lastSafeY: startY,
    lastHazardY: startY,
  };
}

/**
 * Computes difficulty in [0, 1] from current altitude score.
 */
export function getDifficulty(score: number): number {
  return Math.max(0, Math.min(1, score / 6500));
}

/**
 * Generates the initial guaranteed-safe starting platforms.
 */
export function createStarterPlatforms(
  state: GeneratorState,
  startY: number,
  rng: () => number = Math.random
): Platform[] {
  const platforms: Platform[] = [];

  // Wide sturdy base branch right beneath the cat
  platforms.push(
    makePlatform(
      state.nextId++,
      WORLD_WIDTH / 2 - 52,
      startY,
      104,
      'standard',
      rng
    )
  );

  state.highestY = startY;
  state.lastSafeY = startY;

  // Populate initial climb upward
  const { platforms: initial } = generateUpTo(
    state,
    startY - 900,
    startY,
    rng
  );
  platforms.push(...initial);
  return platforms;
}

/**
 * Generates platforms and optional hazards up to `targetTopY` (remember: higher = more negative Y).
 */
export function generateUpTo(
  state: GeneratorState,
  targetTopY: number,
  originY: number,
  rng: () => number = Math.random
): { platforms: Platform[]; hazards: Hazard[] } {
  const platforms: Platform[] = [];
  const hazards: Hazard[] = [];

  while (state.highestY > targetTopY) {
    const climbedPx = Math.max(0, originY - state.highestY);
    const score = climbedPx * SCORE_PER_PIXEL;
    const diff = getDifficulty(score);

    // Vertical gap scales with difficulty but stays strictly below max jump height (~160px)
    const minGap = 44 + diff * 26;
    const maxGap = 76 + diff * 48;
    const gap = minGap + rng() * (maxGap - minGap);

    const rawNextY = state.highestY - gap;
    const width = Math.round(PLATFORM_WIDTH - diff * 10);
    const x = 14 + rng() * (WORLD_WIDTH - width - 28);

    // Choose platform kind; guarantee we never exceed 135px without a safe (non-fragile) platform
    const mustBeSafe = state.lastSafeY - rawNextY > 105;
    const kind = pickPlatformKind(diff, mustBeSafe, rng);
    const nextY =
      kind !== 'fragile'
        ? Math.max(rawNextY, state.lastSafeY - 135)
        : rawNextY;

    const plat = makePlatform(state.nextId++, x, nextY, width, kind, rng);

    // Attach power-ups only on non-fragile platforms
    if (kind !== 'fragile') {
      plat.powerUp = maybeCreatePowerUp(score, width, rng);
      state.lastSafeY = nextY;
    }

    platforms.push(plat);
    state.highestY = nextY;

    // Occasionally spawn a fragile decoy branch offset horizontally
    if (kind === 'standard' && diff > 0.12 && rng() < 0.14 + diff * 0.14) {
      const decoyX =
        x > WORLD_WIDTH / 2
          ? 14 + rng() * Math.max(20, x - width - 24)
          : Math.min(
              WORLD_WIDTH - width - 14,
              x + width + 18 + rng() * Math.max(20, WORLD_WIDTH - (x + width * 2 + 32))
            );
      platforms.push(
        makePlatform(
          state.nextId++,
          decoyX,
          nextY + (rng() - 0.5) * 26,
          width,
          'fragile',
          rng
        )
      );
    }

    // Gently introduce grumpy gingerbread hazards after HAZARD_MIN_SCORE,
    // positioned well above the platform so you never bonk them immediately on bounce.
    if (
      score >= HAZARD_MIN_SCORE &&
      state.lastHazardY - nextY > 420 - diff * 110 &&
      rng() < 0.08 + diff * 0.1
    ) {
      const hazardKind: HazardKind = 'gingerbread';
      const hx = 64 + rng() * (WORLD_WIDTH - 128);
      hazards.push({
        id: state.nextId++,
        kind: hazardKind,
        x: hx,
        y: nextY - 64,
        prevX: hx,
        prevY: nextY - 64,
        radius: 17,
        baseX: hx,
        baseY: nextY - 64,
        range: 48 + rng() * 34,
        speed: (1.4 + diff * 1.0 + rng() * 0.4) * GAME_SPEED_SCALE,
        phase: rng() * Math.PI * 2,
        seed: rng() * 1000,
        defeated: false,
        defeatVy: 0,
        rotation: 0,
        prevRotation: 0,
        fadeAlpha: 1,
        prevFadeAlpha: 1,
      });
      state.lastHazardY = nextY;
    }
  }

  return { platforms, hazards };
}

function pickPlatformKind(
  diff: number,
  mustBeSafe: boolean,
  rng: () => number
): PlatformKind {
  const r = rng();
  const movingHChance = 0.08 + diff * 0.22;
  const movingVChance = diff > 0.25 ? 0.04 + diff * 0.1 : 0;
  const disappearingChance = diff > 0.15 ? 0.06 + diff * 0.14 : 0;
  const fragileChance = mustBeSafe ? 0 : 0.06 + diff * 0.14;

  let acc = movingHChance;
  if (r < acc) return 'moving-h';
  acc += movingVChance;
  if (r < acc) return 'moving-v';
  acc += disappearingChance;
  if (r < acc) return 'disappearing';
  acc += fragileChance;
  if (r < acc) return 'fragile';
  return 'standard';
}

function maybeCreatePowerUp(
  score: number,
  platformWidth: number,
  rng: () => number
): PowerUp | null {
  const r = rng();
  let kind: PowerUpKind | null = null;

  if (score > 250 && r < 0.022) {
    kind = 'jetpack';
  } else if (r < 0.075) {
    kind = 'spring';
  } else if (r < 0.115) {
    kind = 'ornament';
  }

  if (!kind) return null;
  return {
    kind,
    offsetX: platformWidth * 0.25 + rng() * (platformWidth * 0.5),
    used: false,
    anim: 0,
    prevAnim: 0,
  };
}

function makePlatform(
  id: number,
  x: number,
  y: number,
  width: number,
  kind: PlatformKind,
  rng: () => number
): Platform {
  const moveRange =
    kind === 'moving-h'
      ? 45 + rng() * 65
      : kind === 'moving-v'
        ? 24 + rng() * 26
        : 0;
  return {
    id,
    x,
    y,
    prevX: x,
    prevY: y,
    width,
    height: PLATFORM_HEIGHT,
    kind,
    seed: rng() * 1000,
    baseX: x,
    baseY: y,
    moveRange,
    moveSpeed: (1.3 + rng() * 1.1) * GAME_SPEED_SCALE,
    movePhase: rng() * Math.PI * 2,
    broken: false,
    fadeAlpha: 1,
    prevFadeAlpha: 1,
    bounceAnim: 0,
    bounceOffset: 0,
    prevBounceOffset: 0,
    bounceVel: 0,
    breakProgress: 0,
    prevBreakProgress: 0,
    powerUp: null,
  };
}
