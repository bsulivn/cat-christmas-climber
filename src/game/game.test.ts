import { describe, expect, it } from 'vitest';
import { touchWorldXToSteer } from '../input/input';
import {
  BOUNCE_VELOCITY,
  GRAVITY,
  HAZARD_MIN_SCORE,
  JETPACK_DURATION,
  JETPACK_VELOCITY,
  ORNAMENT_VELOCITY,
  SPRING_VELOCITY,
  WORLD_WIDTH,
} from './constants';
import {
  createGeneratorState,
  createStarterPlatforms,
  generateUpTo,
} from './generator';
import {
  checkHazardCollision,
  checkPlatformLanding,
  shortestWrappedDeltaX,
  stepPlayerPhysics,
  wrapHorizontal,
} from './physics';
import type { Hazard, Platform, Player } from './types';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    x: WORLD_WIDTH / 2,
    y: 400,
    vx: 0,
    vy: 120,
    width: 42,
    height: 48,
    facing: 1,
    catId: 'ollie',
    jetpackTimer: 0,
    invincibleTimer: 0,
    squash: 0,
    pose: 'fall',
    tailPhase: 0,
    ...overrides,
  };
}

function makePlatform(overrides: Partial<Platform> = {}): Platform {
  return {
    id: 1,
    x: 160,
    y: 400,
    width: 74,
    height: 16,
    kind: 'standard',
    seed: 1,
    baseX: 160,
    baseY: 400,
    moveRange: 0,
    moveSpeed: 0,
    movePhase: 0,
    broken: false,
    fadeAlpha: 1,
    bounceAnim: 0,
    powerUp: null,
    ...overrides,
  };
}

describe('horizontal wrap-around', () => {
  it('wraps negative and overflow X coordinates into [0, WORLD_WIDTH)', () => {
    expect(wrapHorizontal(-10, WORLD_WIDTH)).toBe(WORLD_WIDTH - 10);
    expect(wrapHorizontal(WORLD_WIDTH + 25, WORLD_WIDTH)).toBe(25);
    expect(wrapHorizontal(0, WORLD_WIDTH)).toBe(0);
  });

  it('computes shortest wrapped delta across screen seam', () => {
    expect(shortestWrappedDeltaX(10, WORLD_WIDTH - 10, WORLD_WIDTH)).toBe(-20);
    expect(shortestWrappedDeltaX(WORLD_WIDTH - 10, 10, WORLD_WIDTH)).toBe(20);
  });

  it('wraps player position during physics step', () => {
    const p = makePlayer({ x: 4, vx: -200, vy: 0 });
    stepPlayerPhysics(p, { steer: -1, dragTargetX: null }, 0.1, WORLD_WIDTH);
    expect(p.x).toBeGreaterThan(WORLD_WIDTH - 40);
    expect(p.x).toBeLessThan(WORLD_WIDTH);
  });
});

describe('platform landing collision', () => {
  it('detects landing when falling feet cross platform top', () => {
    const p = makePlayer({ x: 190, y: 404, vy: 200 });
    const plat = makePlatform({ x: 160, y: 400, width: 74 });
    expect(checkPlatformLanding(p, 396, plat)).toBe(true);
  });

  it('ignores collision when moving upward', () => {
    const p = makePlayer({ x: 190, y: 404, vy: -300 });
    const plat = makePlatform({ x: 160, y: 400, width: 74 });
    expect(checkPlatformLanding(p, 412, plat)).toBe(false);
  });

  it('ignores broken platforms', () => {
    const p = makePlayer({ x: 190, y: 404, vy: 200 });
    const plat = makePlatform({ x: 160, y: 400, width: 74, broken: true });
    expect(checkPlatformLanding(p, 396, plat)).toBe(false);
  });

  it('supports landing across horizontal wrap-around edge', () => {
    const p = makePlayer({ x: 3, y: 404, vy: 200 });
    const plat = makePlatform({ x: WORLD_WIDTH - 60, y: 400, width: 74 });
    expect(checkPlatformLanding(p, 396, plat)).toBe(true);
  });
});

describe('hazard collision', () => {
  const baseHazard: Hazard = {
    id: 99,
    kind: 'gingerbread',
    x: 200,
    y: 360,
    radius: 19,
    baseX: 200,
    baseY: 360,
    range: 40,
    speed: 1.5,
    phase: 0,
    seed: 1,
    defeated: false,
    defeatVy: 0,
  };

  it('stomps hazard when falling onto it from above', () => {
    const p = makePlayer({ x: 200, y: 372, vy: 240 });
    expect(checkHazardCollision(p, 355, baseHazard)).toBe('stomp');
  });

  it('hits player when colliding from below while rising', () => {
    const p = makePlayer({ x: 200, y: 392, vy: -240 });
    expect(checkHazardCollision(p, 405, baseHazard)).toBe('hit');
  });

  it('stomps hazard automatically while jetpack is active', () => {
    const p = makePlayer({ x: 200, y: 392, vy: -900, jetpackTimer: 1.2 });
    expect(checkHazardCollision(p, 410, baseHazard)).toBe('stomp');
  });
});

describe('platform generator reachability & difficulty', () => {
  it('guarantees every safe platform is within max jump height', () => {
    const maxJumpHeight = (BOUNCE_VELOCITY * BOUNCE_VELOCITY) / (2 * GRAVITY);
    const originY = 570;
    const state = createGeneratorState(originY);

    // Deterministic LCG for reproducible test
    let s = 12345;
    const rng = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };

    const starter = createStarterPlatforms(state, originY, rng);
    const { platforms: more } = generateUpTo(state, originY - 12000, originY, rng);
    const allSafe = [...starter, ...more]
      .filter((p) => p.kind !== 'fragile')
      .sort((a, b) => b.y - a.y); // bottom to top

    for (let i = 1; i < allSafe.length; i++) {
      const gap = allSafe[i - 1].y - allSafe[i].y;
      expect(gap).toBeLessThan(maxJumpHeight);
    }
  });

  it('preserves exact jump heights and Star Boost climb distance at the tuned game speed', () => {
    expect((BOUNCE_VELOCITY * BOUNCE_VELOCITY) / (2 * GRAVITY)).toBeCloseTo(
      (690 * 690) / (2 * 1480),
      6
    );
    expect((SPRING_VELOCITY * SPRING_VELOCITY) / (2 * GRAVITY)).toBeCloseTo(
      (1120 * 1120) / (2 * 1480),
      6
    );
    expect((ORNAMENT_VELOCITY * ORNAMENT_VELOCITY) / (2 * GRAVITY)).toBeCloseTo(
      (940 * 940) / (2 * 1480),
      6
    );
    expect(Math.abs(JETPACK_VELOCITY) * JETPACK_DURATION).toBeCloseTo(980 * 2.35, 6);
  });

  it('does not spawn hazards below HAZARD_MIN_SCORE', () => {
    const originY = 570;
    const state = createGeneratorState(originY);
    const { hazards } = generateUpTo(
      state,
      originY - (HAZARD_MIN_SCORE / 0.5) * 0.8,
      originY,
      () => 0.01
    );
    expect(hazards.length).toBe(0);
  });
});

describe('touch left/right steering', () => {
  it('steers left for any touch on left half and right for right half', () => {
    expect(touchWorldXToSteer(10, WORLD_WIDTH)).toBe(-1);
    expect(touchWorldXToSteer(199, WORLD_WIDTH)).toBe(-1);
    expect(touchWorldXToSteer(200, WORLD_WIDTH)).toBe(1);
    expect(touchWorldXToSteer(390, WORLD_WIDTH)).toBe(1);
  });

  it('always moves player left when steering left regardless of starting X', () => {
    for (const startX of [30, 200, 350]) {
      const p = makePlayer({ x: startX, vx: 0, vy: 0 });
      stepPlayerPhysics(p, { steer: -1, dragTargetX: null }, 0.05, WORLD_WIDTH);
      expect(p.vx).toBeLessThan(0);
      expect(p.facing).toBe(-1);
    }
  });
});
