import {
  GRAVITY,
  MAX_FALL_SPEED,
  PLAYER_ACCEL_X,
  PLAYER_FRICTION_X,
  PLAYER_MAX_SPEED_X,
  WORLD_WIDTH,
} from './constants';
import {
  clamp,
  damp,
  easeOutCubic,
  fitOscillationBounds,
  smoothstep,
  stepSpring,
} from './motion';
import type { Hazard, InputState, Platform, Player } from './types';

/**
 * Wraps an X coordinate seamlessly across [0, worldWidth].
 */
export function wrapHorizontal(x: number, worldWidth = WORLD_WIDTH): number {
  let wrapped = x % worldWidth;
  if (wrapped < 0) {
    wrapped += worldWidth;
  }
  return wrapped;
}

/**
 * Computes shortest signed horizontal delta on a wrapped cylinder.
 */
export function shortestWrappedDeltaX(
  fromX: number,
  toX: number,
  worldWidth = WORLD_WIDTH
): number {
  let dx = toX - fromX;
  if (dx > worldWidth / 2) dx -= worldWidth;
  if (dx < -worldWidth / 2) dx += worldWidth;
  return dx;
}

/**
 * Steps secondary spring-driven cat animation (facing turnaround, banking/arc tilt,
 * elastic squash/stretch, and organic pose crossfade weights).
 */
export function stepPlayerSecondaryAnimation(player: Player, dt: number): void {
  const currFacing = player.facingScale ?? player.facing;
  const currFacingVel = player.facingVel ?? 0;
  player.prevFacingScale = currFacing;
  const facingRes = stepSpring(currFacing, currFacingVel, player.facing, 24, 0.88, dt);
  player.facingScale = clamp(facingRes.value, -1.04, 1.04);
  player.facingVel = facingRes.velocity;
  if (Math.abs(player.facingScale - player.facing) < 0.002 && Math.abs(player.facingVel) < 0.01) {
    player.facingScale = player.facing;
    player.facingVel = 0;
  }

  // Velocity-driven horizontal banking + graceful jump-arc pitch across the apex
  const isBoosting = player.jetpackTimer > 0;
  const bank =
    clamp(player.vx / PLAYER_MAX_SPEED_X, -1.25, 1.25) * (isBoosting ? 0.25 : 0.19);
  const arcPitch = isBoosting
    ? Math.sin(player.tailPhase * 0.65) * 0.032
    : clamp(player.vy / 860, -1, 1) * 0.085 * player.facingScale;
  const targetTilt = bank + arcPitch;

  const currTilt = player.tilt ?? 0;
  const currTiltVel = player.tiltVel ?? 0;
  player.prevTilt = currTilt;
  const tiltRes = stepSpring(currTilt, currTiltVel, targetTilt, 19, 0.84, dt);
  player.tilt = tiltRes.value;
  player.tiltVel = tiltRes.velocity;

  // Dynamic squash/stretch target:
  // - Star Boost: sleek stretch with subtle rhythmic pulse
  // - Apex hang-time (|vy| near 0): gentle weightless puff
  // - Fast rise / fast fall: subtle aerodynamic elongation
  let targetSquash = 0;
  if (isBoosting) {
    targetSquash = -0.10 + Math.sin(player.tailPhase * 0.75) * 0.032;
  } else {
    const absVy = Math.abs(player.vy);
    if (absVy < 185) {
      targetSquash = 0.055 * (1 - absVy / 185);
    } else if (absVy > 260) {
      targetSquash = -clamp((absVy - 260) / 1500, 0, 0.12);
    }
  }

  player.prevSquash = player.squash;
  const squashRes = stepSpring(
    player.squash,
    player.squashVel ?? 0,
    targetSquash,
    25,
    0.5,
    dt
  );
  player.squash = clamp(squashRes.value, -0.34, 0.34);
  player.squashVel = squashRes.velocity;
  if (Math.abs(player.squash - targetSquash) < 0.001 && Math.abs(player.squashVel) < 0.01) {
    player.squash = targetSquash;
    player.squashVel = 0;
  }

  // Smooth organic pose blend weights (jump <-> fall across apex, and boost enter/exit)
  const currFall = player.fallBlend ?? (player.vy < 0 ? 0 : 1);
  player.prevFallBlend = currFall;
  const targetFall = smoothstep(-85, 85, player.vy);
  player.fallBlend = damp(currFall, targetFall, 24, dt);

  const currBoost = player.boostBlend ?? (isBoosting ? 1 : 0);
  player.prevBoostBlend = currBoost;
  const targetBoost = isBoosting
    ? player.jetpackTimer < 0.22
      ? smoothstep(0, 0.22, player.jetpackTimer)
      : 1
    : 0;
  player.boostBlend = damp(currBoost, targetBoost, 22, dt);
}

/**
 * Advances player kinematics by dt seconds.
 * Returns the previous feet Y coordinate for swept platform landing checks.
 */
export function stepPlayerPhysics(
  player: Player,
  input: InputState,
  dt: number,
  worldWidth = WORLD_WIDTH
): number {
  const prevY = player.y;
  player.prevX = player.x;
  player.prevY = player.y;

  // Horizontal steering
  if (input.dragTargetX !== null) {
    const dx = shortestWrappedDeltaX(player.x, input.dragTargetX, worldWidth);
    const desiredVx = clamp(
      dx * 12.5,
      -PLAYER_MAX_SPEED_X * 1.25,
      PLAYER_MAX_SPEED_X * 1.25
    );
    player.vx = damp(player.vx, desiredVx, 20, dt);
  } else if (Math.abs(input.steer) > 0.01) {
    const clampedSteer = clamp(input.steer, -1, 1);
    // Crisp counter-steer boost when reversing direction so left/right touch feels snappy
    const reversing = player.vx !== 0 && Math.sign(clampedSteer) !== Math.sign(player.vx);
    const accel = PLAYER_ACCEL_X * (reversing ? 1.55 : 1);
    player.vx += clampedSteer * accel * dt;
    const maxSpd = PLAYER_MAX_SPEED_X * Math.max(0.35, Math.abs(clampedSteer));
    if (player.vx > maxSpd) player.vx = maxSpd;
    if (player.vx < -maxSpd) player.vx = -maxSpd;
  } else {
    const damping = Math.exp(-PLAYER_FRICTION_X * dt);
    player.vx *= damping;
    if (Math.abs(player.vx) < 2) player.vx = 0;
  }

  if (player.vx > 14) player.facing = 1;
  else if (player.vx < -14) player.facing = -1;

  // Vertical physics
  if (player.jetpackTimer > 0) {
    player.jetpackTimer = Math.max(0, player.jetpackTimer - dt);
    player.pose = 'boost';
  } else {
    player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * dt);
    player.pose = player.vy < 0 ? 'jump' : 'fall';
  }

  if (player.invincibleTimer > 0) {
    player.invincibleTimer = Math.max(0, player.invincibleTimer - dt);
  }

  player.x = wrapHorizontal(player.x + player.vx * dt, worldWidth);
  player.y += player.vy * dt;

  // Advance tail/pulse phase and spring-damped secondary animation
  player.tailPhase += dt * (player.jetpackTimer > 0 ? 16 : 7);
  stepPlayerSecondaryAnimation(player, dt);

  return prevY;
}

/**
 * Checks if a falling player's feet crossed the top surface of a platform.
 * Accounts for horizontal wrap-around so landing near screen edges feels fair.
 */
export function checkPlatformLanding(
  player: Player,
  prevFeetY: number,
  platform: Platform,
  worldWidth = WORLD_WIDTH
): boolean {
  if (platform.broken || player.vy <= 0 || player.jetpackTimer > 0) {
    return false;
  }

  const feetCrossed =
    prevFeetY <= platform.y + 8 && player.y >= platform.y - 2;
  if (!feetCrossed) return false;

  const footHalfWidth = player.width * 0.36;
  const platLeft = platform.x;
  const platRight = platform.x + platform.width;

  // Check primary and wrapped copies of player's x
  const offsets = [0, -worldWidth, worldWidth];
  for (const offset of offsets) {
    const px = player.x + offset;
    if (px + footHalfWidth >= platLeft && px - footHalfWidth <= platRight) {
      return true;
    }
  }
  return false;
}

export type HazardCollisionResult = 'none' | 'stomp' | 'hit';

/**
 * Checks collision between player and an active hazard.
 * Falling onto the top half of a hazard stomps it; side/bottom contact hits the player.
 */
export function checkHazardCollision(
  player: Player,
  prevFeetY: number,
  hazard: Hazard,
  worldWidth = WORLD_WIDTH
): HazardCollisionResult {
  if (hazard.defeated) return 'none';

  const playerCenterY = player.y - player.height * 0.48;
  const dx = shortestWrappedDeltaX(player.x, hazard.x, worldWidth);
  const dy = playerCenterY - hazard.y;
  const hitRadius = hazard.radius + player.width * 0.24;

  if (dx * dx + dy * dy > hitRadius * hitRadius) {
    return 'none';
  }

  // Invincible / jetpack automatically stomps hazards out of the way
  if (player.jetpackTimer > 0 || player.invincibleTimer > 0) {
    return 'stomp';
  }

  // Falling from above onto the hazard
  if (player.vy > 0 && prevFeetY <= hazard.y + hazard.radius * 0.65) {
    return 'stomp';
  }

  return 'hit';
}

/**
 * Updates moving platforms' positions, spring-damped bounce dip, and break animations.
 */
export function stepPlatformMotion(
  platform: Platform,
  dt: number,
  worldWidth = WORLD_WIDTH
): void {
  platform.prevX = platform.x;
  platform.prevY = platform.y;
  platform.prevFadeAlpha = platform.fadeAlpha;
  platform.prevBreakProgress = platform.breakProgress ?? 0;

  // Spring-damped platform dip & elastic rebound
  const currBounce = platform.bounceOffset ?? 0;
  const currBounceVel = platform.bounceVel ?? 0;
  platform.prevBounceOffset = currBounce;
  if (Math.abs(currBounce) > 0.008 || Math.abs(currBounceVel) > 0.05) {
    const res = stepSpring(currBounce, currBounceVel, 0, 28, 0.38, dt);
    platform.bounceOffset = res.value;
    platform.bounceVel = res.velocity;
  } else {
    platform.bounceOffset = 0;
    platform.bounceVel = 0;
  }

  if (platform.bounceAnim > 0) {
    platform.bounceAnim = Math.max(0, platform.bounceAnim - dt * 5);
  }
  if (platform.powerUp) {
    platform.powerUp.prevAnim = platform.powerUp.anim;
    if (platform.powerUp.anim > 0) {
      platform.powerUp.anim = Math.max(0, platform.powerUp.anim - dt * 3.2);
    }
  }

  if (platform.kind === 'moving-h' && !platform.broken) {
    platform.movePhase += platform.moveSpeed * dt;
    const { center, amplitude } = fitOscillationBounds(
      platform.baseX,
      platform.moveRange,
      8,
      worldWidth - platform.width - 8
    );
    platform.x = center + Math.sin(platform.movePhase) * amplitude;
  } else if (platform.kind === 'moving-v' && !platform.broken) {
    platform.movePhase += platform.moveSpeed * dt;
    platform.y = platform.baseY + Math.sin(platform.movePhase) * platform.moveRange;
  }

  if (platform.broken && platform.fadeAlpha > 0) {
    const rate = platform.kind === 'fragile' ? 1.85 : 2.35;
    const nextProgress = Math.min(1, (platform.breakProgress ?? 0) + dt * rate);
    platform.breakProgress = nextProgress;

    if (platform.kind === 'fragile') {
      // Hold visible while halves tumble apart, then dissolve smoothly
      platform.fadeAlpha = Math.max(0, 1 - smoothstep(0.35, 1, nextProgress));
    } else {
      // Soft frost-puff ease-out dissolve
      platform.fadeAlpha = Math.max(0, 1 - easeOutCubic(nextProgress));
    }
  }
}

/**
 * Updates hazard patrol / swing motion with smooth turnaround easing.
 */
export function stepHazardMotion(
  hazard: Hazard,
  dt: number,
  worldWidth = WORLD_WIDTH
): void {
  hazard.prevX = hazard.x;
  hazard.prevY = hazard.y;
  hazard.prevRotation = hazard.rotation ?? 0;
  hazard.prevFadeAlpha = hazard.fadeAlpha ?? 1;

  if (hazard.defeated) {
    hazard.defeatVy += GRAVITY * dt;
    hazard.y += hazard.defeatVy * dt;
    hazard.rotation = (hazard.rotation ?? 0) + 11 * dt;
    hazard.fadeAlpha = Math.max(0, (hazard.fadeAlpha ?? 1) - dt * 1.45);
    return;
  }

  hazard.phase += hazard.speed * dt;
  if (hazard.kind === 'gingerbread') {
    const { center, amplitude } = fitOscillationBounds(
      hazard.baseX,
      hazard.range,
      24,
      worldWidth - 24
    );
    hazard.x = center + Math.sin(hazard.phase) * amplitude;
    const vx = Math.cos(hazard.phase) * amplitude * hazard.speed;
    // Subtle rhythmic waddle & tiny stride hop
    hazard.y = hazard.baseY - Math.abs(Math.sin(hazard.phase * 2.4)) * 2.5;
    hazard.rotation =
      Math.sin(hazard.phase * 2.4) * 0.08 + clamp(vx / 220, -1, 1) * 0.07;
  } else {
    // Swinging ornament pendulum arc with matching pendulum rotation
    hazard.x = hazard.baseX + Math.sin(hazard.phase) * hazard.range;
    hazard.y = hazard.baseY + Math.abs(Math.cos(hazard.phase)) * 16;
    hazard.rotation = -Math.sin(hazard.phase) * 0.34;
  }
}
