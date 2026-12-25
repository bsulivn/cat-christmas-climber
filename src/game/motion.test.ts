import { describe, expect, it } from 'vitest';
import { WORLD_WIDTH } from './constants';
import { GameEngine } from './engine';
import {
  FIXED_DT,
  damp,
  easeOutBack,
  fitOscillationBounds,
  lerpWrapped,
  stepSpring,
} from './motion';
import { stepHazardMotion, stepPlatformMotion, stepPlayerPhysics } from './physics';
import type { Hazard, Platform, Player } from './types';

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    x: WORLD_WIDTH / 2,
    y: 400,
    prevX: WORLD_WIDTH / 2,
    prevY: 400,
    vx: 0,
    vy: 0,
    width: 42,
    height: 48,
    facing: 1,
    facingScale: 1,
    prevFacingScale: 1,
    facingVel: 0,
    tilt: 0,
    prevTilt: 0,
    tiltVel: 0,
    catId: 'ollie',
    jetpackTimer: 0,
    invincibleTimer: 0,
    squash: 0,
    prevSquash: 0,
    squashVel: 0,
    pose: 'jump',
    fallBlend: 0,
    prevFallBlend: 0,
    boostBlend: 0,
    prevBoostBlend: 0,
    tailPhase: 0,
    ...overrides,
  };
}

describe('motion utilities', () => {
  it('converges critically damped spring monotonically with zero overshoot', () => {
    let value = 0;
    let velocity = 0;
    const target = -200;

    for (let i = 0; i < 180; i++) {
      const next = stepSpring(value, velocity, target, 14, 1.0, FIXED_DT);
      expect(next.value).toBeLessThanOrEqual(value + 1e-6);
      expect(next.value).toBeGreaterThanOrEqual(target - 1e-6);
      value = next.value;
      velocity = next.velocity;
    }

    expect(value).toBeCloseTo(target, 1);
  });

  it('produces elastic rebound with underdamped spring and settles at target', () => {
    let value = 0;
    let velocity = 140;
    let maxDip = 0;
    let minRebound = 0;

    for (let i = 0; i < 240; i++) {
      const next = stepSpring(value, velocity, 0, 28, 0.38, FIXED_DT);
      value = next.value;
      velocity = next.velocity;
      maxDip = Math.max(maxDip, value);
      minRebound = Math.min(minRebound, value);
    }

    expect(maxDip).toBeGreaterThan(2);
    expect(minRebound).toBeLessThan(-0.3);
    expect(Math.abs(value)).toBeLessThan(0.05);
  });

  it('interpolates wrapped X coordinates across the screen seam without flashing', () => {
    const mid = lerpWrapped(WORLD_WIDTH - 10, 10, 0.5, WORLD_WIDTH);
    expect(mid).toBeCloseTo(0, 5);

    const quarter = lerpWrapped(10, WORLD_WIDTH - 10, 0.25, WORLD_WIDTH);
    expect(quarter).toBeCloseTo(5, 5);
  });

  it('keeps sinusoidal oscillation strictly inside bounds without flat-spotting', () => {
    const { center, amplitude } = fitOscillationBounds(380, 90, 8, 318);
    expect(center - amplitude).toBeGreaterThanOrEqual(8);
    expect(center + amplitude).toBeLessThanOrEqual(318);
    expect(amplitude).toBeGreaterThan(0);
  });

  it('smooths framerate-independently with damp and overshoots cleanly with easeOutBack', () => {
    const oneStep = damp(0, 100, 10, 1 / 60);
    const twoHalfSteps = damp(damp(0, 100, 10, 1 / 120), 100, 10, 1 / 120);
    expect(oneStep).toBeCloseTo(twoHalfSteps, 8);
    expect(easeOutBack(0.6)).toBeGreaterThan(1);
    expect(easeOutBack(1)).toBeCloseTo(1, 6);
  });
});

describe('secondary cat animation & smooth motion', () => {
  it('smoothly animates facingScale instead of snapping instantaneously', () => {
    const p = makePlayer({ facing: 1, facingScale: 1, vx: 0 });
    stepPlayerPhysics(p, { steer: -1, dragTargetX: null }, FIXED_DT);
    expect(p.facing).toBe(-1);
    // Immediately after flipping logical facing, visual facingScale is still easing smoothly
    expect(p.facingScale!).toBeGreaterThan(-0.95);
    expect(p.facingScale!).toBeLessThan(1);

    for (let i = 0; i < 40; i++) {
      stepPlayerPhysics(p, { steer: -1, dragTargetX: null }, FIXED_DT);
    }
    expect(p.facingScale!).toBeCloseTo(-1, 1);
  });

  it('banks cat tilt into horizontal velocity and crossfades jump to fall across apex', () => {
    const p = makePlayer({ vy: -120, fallBlend: 0 });
    for (let i = 0; i < 24; i++) {
      stepPlayerPhysics(p, { steer: 1, dragTargetX: null }, FIXED_DT);
    }
    expect(p.tilt!).toBeGreaterThan(0.1);

    // Rising fast -> low fallBlend; falling fast -> high fallBlend
    const rising = makePlayer({ vy: -400, fallBlend: 0 });
    stepPlayerPhysics(rising, { steer: 0, dragTargetX: null }, FIXED_DT);
    expect(rising.fallBlend!).toBeLessThan(0.1);

    const apex = makePlayer({ vy: 0, fallBlend: 0 });
    for (let i = 0; i < 15; i++) {
      stepPlayerPhysics(apex, { steer: 0, dragTargetX: null }, FIXED_DT);
    }
    expect(apex.fallBlend!).toBeGreaterThan(0.25);
    expect(apex.fallBlend!).toBeLessThan(0.99);
  });

  it('runs platform spring dip and smooth hazard turnaround within world bounds', () => {
    const plat: Platform = {
      id: 1,
      x: 340,
      y: 200,
      width: 74,
      height: 16,
      kind: 'moving-h',
      seed: 1,
      baseX: 340,
      baseY: 200,
      moveRange: 80,
      moveSpeed: 2,
      movePhase: 0,
      broken: false,
      fadeAlpha: 1,
      bounceAnim: 1,
      bounceOffset: 1.5,
      bounceVel: 140,
      powerUp: null,
    };

    stepPlatformMotion(plat, FIXED_DT, WORLD_WIDTH);
    expect(plat.bounceOffset!).toBeGreaterThan(1.5);
    expect(plat.x).toBeLessThanOrEqual(WORLD_WIDTH - plat.width - 8);
    expect(plat.x).toBeGreaterThanOrEqual(8);

    const hazard: Hazard = {
      id: 2,
      kind: 'gingerbread',
      x: 375,
      y: 120,
      radius: 17,
      baseX: 375,
      baseY: 120,
      range: 70,
      speed: 2,
      phase: 0,
      seed: 1,
      defeated: false,
      defeatVy: 0,
    };
    for (let i = 0; i < 60; i++) {
      stepHazardMotion(hazard, FIXED_DT, WORLD_WIDTH);
      expect(hazard.x).toBeGreaterThanOrEqual(24 - 1e-6);
      expect(hazard.x).toBeLessThanOrEqual(WORLD_WIDTH - 24 + 1e-6);
    }
  });
});

describe('fixed-timestep engine accumulator & spring camera', () => {
  it('produces identical simulation progression on 60Hz and 120Hz frame pacing with valid renderAlpha', () => {
    const input = { steer: 0.4, dragTargetX: null };

    const engine60 = new GameEngine(0, 'ollie');
    engine60.startGame('ollie');

    const engine120 = new GameEngine(0, 'ollie');
    engine120.startGame('ollie');
    // Mirror initial generated world so both engines run on the exact same platforms
    engine120.platforms = engine60.platforms.map((p) => ({
      ...p,
      powerUp: p.powerUp ? { ...p.powerUp } : null,
    }));
    engine120.hazards = [];
    engine60.hazards = [];

    for (let i = 0; i < 30; i++) {
      engine60.update(1 / 60, input);
      expect(engine60.renderAlpha).toBeGreaterThanOrEqual(0);
      expect(engine60.renderAlpha).toBeLessThanOrEqual(1);
    }

    for (let i = 0; i < 60; i++) {
      engine120.update(1 / 120, input);
      expect(engine120.renderAlpha).toBeGreaterThanOrEqual(0);
      expect(engine120.renderAlpha).toBeLessThanOrEqual(1);
    }

    // Both ran 0.5s of fixed-step simulation identically regardless of refresh rate
    expect(engine60.elapsed).toBeCloseTo(engine120.elapsed, 4);
    expect(engine60.player.x).toBeCloseTo(engine120.player.x, 3);
    expect(engine60.player.y).toBeCloseTo(engine120.player.y, 3);
    expect(engine60.cameraY).toBeCloseTo(engine120.cameraY, 3);
  });

  it('retains fractional remainder in renderAlpha on non-integer refresh rates (e.g. 90Hz)', () => {
    const engine = new GameEngine(0, 'ollie');
    engine.startGame('ollie');
    engine.update(1 / 90, { steer: 0, dragTargetX: null });
    // 1/90s = 11.11ms -> 1 fixed step (8.33ms) + 2.78ms remainder -> alpha ~= 0.333
    expect(engine.renderAlpha).toBeCloseTo(1 / 3, 2);
  });

  it('tracks upward climbs smoothly with spring camera and emits Star Boost trail points', () => {
    const engine = new GameEngine(0, 'ginger');
    engine.startGame('ginger');
    engine.player.jetpackTimer = 1.0;

    let prevCamY = engine.cameraY;
    for (let i = 0; i < 40; i++) {
      engine.stepFixed(FIXED_DT, { steer: 0, dragTargetX: null });
      expect(engine.cameraY).toBeLessThanOrEqual(prevCamY + 1e-6);
      prevCamY = engine.cameraY;
    }

    expect(engine.cameraY).toBeLessThan(0);
    expect(engine.boostTrail.length).toBeGreaterThan(5);
  });
});
