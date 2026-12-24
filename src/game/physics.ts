import {
  GRAVITY,
  MAX_FALL_SPEED,
  PLAYER_ACCEL_X,
  PLAYER_FRICTION_X,
  PLAYER_MAX_SPEED_X,
  WORLD_WIDTH,
} from './constants';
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

  // Horizontal steering
  if (input.dragTargetX !== null) {
    const dx = shortestWrappedDeltaX(player.x, input.dragTargetX, worldWidth);
    const desiredVx = Math.max(
      -PLAYER_MAX_SPEED_X * 1.25,
      Math.min(PLAYER_MAX_SPEED_X * 1.25, dx * 12)
    );
    player.vx += (desiredVx - player.vx) * Math.min(1, dt * 18);
  } else if (Math.abs(input.steer) > 0.01) {
    const clampedSteer = Math.max(-1, Math.min(1, input.steer));
    player.vx += clampedSteer * PLAYER_ACCEL_X * dt;
    const maxSpd = PLAYER_MAX_SPEED_X * Math.max(0.35, Math.abs(clampedSteer));
    if (player.vx > maxSpd) player.vx = maxSpd;
    if (player.vx < -maxSpd) player.vx = -maxSpd;
  } else {
    const damping = Math.exp(-PLAYER_FRICTION_X * dt);
    player.vx *= damping;
    if (Math.abs(player.vx) < 2) player.vx = 0;
  }

  if (player.vx > 12) player.facing = 1;
  else if (player.vx < -12) player.facing = -1;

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

  // Relax squash/stretch and advance tail animation
  player.squash *= Math.exp(-12 * dt);
  if (Math.abs(player.squash) < 0.005) player.squash = 0;
  player.tailPhase += dt * (player.jetpackTimer > 0 ? 16 : 7);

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
  const hitRadius = hazard.radius + player.width * 0.35;

  if (dx * dx + dy * dy > hitRadius * hitRadius) {
    return 'none';
  }

  // Invincible / jetpack automatically stomps hazards out of the way
  if (player.jetpackTimer > 0 || player.invincibleTimer > 0) {
    return 'stomp';
  }

  // Falling from above onto the hazard
  if (player.vy > 0 && prevFeetY <= hazard.y + hazard.radius * 0.35) {
    return 'stomp';
  }

  return 'hit';
}

/**
 * Updates moving platforms' positions.
 */
export function stepPlatformMotion(
  platform: Platform,
  dt: number,
  worldWidth = WORLD_WIDTH
): void {
  if (platform.bounceAnim > 0) {
    platform.bounceAnim = Math.max(0, platform.bounceAnim - dt * 5);
  }
  if (platform.powerUp && platform.powerUp.anim > 0) {
    platform.powerUp.anim = Math.max(0, platform.powerUp.anim - dt * 4);
  }

  if (platform.kind === 'moving-h' && !platform.broken) {
    platform.movePhase += platform.moveSpeed * dt;
    const rawX = platform.baseX + Math.sin(platform.movePhase) * platform.moveRange;
    platform.x = Math.max(8, Math.min(worldWidth - platform.width - 8, rawX));
  } else if (platform.kind === 'moving-v' && !platform.broken) {
    platform.movePhase += platform.moveSpeed * dt;
    platform.y = platform.baseY + Math.sin(platform.movePhase) * platform.moveRange;
  }

  if (platform.broken && platform.fadeAlpha > 0) {
    platform.fadeAlpha = Math.max(0, platform.fadeAlpha - dt * 3.5);
  }
}

/**
 * Updates hazard patrol / swing motion.
 */
export function stepHazardMotion(
  hazard: Hazard,
  dt: number,
  worldWidth = WORLD_WIDTH
): void {
  if (hazard.defeated) {
    hazard.defeatVy += GRAVITY * dt;
    hazard.y += hazard.defeatVy * dt;
    return;
  }

  hazard.phase += hazard.speed * dt;
  if (hazard.kind === 'gingerbread') {
    const rawX = hazard.baseX + Math.sin(hazard.phase) * hazard.range;
    hazard.x = Math.max(24, Math.min(worldWidth - 24, rawX));
  } else {
    // Swinging ornament pendulum arc
    hazard.x = hazard.baseX + Math.sin(hazard.phase) * hazard.range;
    hazard.y = hazard.baseY + Math.abs(Math.cos(hazard.phase)) * 16;
  }
}
