import { WORLD_WIDTH } from './constants';

/** Fixed physics timestep (120Hz) for zero-stutter pacing on 60Hz and 120Hz displays. */
export const FIXED_DT = 1 / 120;

/** Maximum accumulated frame delta to prevent spiral-of-death on tab switches. */
export const MAX_FRAME_DT = 0.05;

export interface SpringStepResult {
  value: number;
  velocity: number;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Framerate-independent exponential smoothing toward target.
 * Higher `lambda` converges faster.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return current;
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const c3 = overshoot + 1;
  const u = clamp(t, 0, 1) - 1;
  return 1 + c3 * u * u * u + overshoot * u * u;
}

/**
 * Exact closed-form damped harmonic oscillator step.
 * Unconditionally stable for any positive dt, omega, and zeta.
 *
 * - `omega`: angular frequency in rad/s (higher = snappier)
 * - `zeta`: damping ratio (<1 underdamped/elastic, 1 critically damped, >1 overdamped)
 */
export function stepSpring(
  value: number,
  velocity: number,
  target: number,
  omega: number,
  zeta: number,
  dt: number
): SpringStepResult {
  if (dt <= 0 || omega <= 0) {
    return { value, velocity };
  }

  const dx = value - target;

  if (Math.abs(zeta - 1) < 1e-4) {
    // Critically damped
    const decay = Math.exp(-omega * dt);
    const b = velocity + omega * dx;
    const newDx = decay * (dx + b * dt);
    const newVel = decay * (velocity - b * omega * dt);
    return { value: target + newDx, velocity: newVel };
  }

  if (zeta < 1) {
    // Underdamped (elastic bounce)
    const wd = omega * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega * dt);
    const c = Math.cos(wd * dt);
    const s = Math.sin(wd * dt);
    const b = (velocity + zeta * omega * dx) / wd;
    const newDx = decay * (dx * c + b * s);
    const newVel =
      decay * (velocity * c - ((zeta * omega * velocity + omega * omega * dx) / wd) * s);
    return { value: target + newDx, velocity: newVel };
  }

  // Overdamped
  const root = omega * Math.sqrt(zeta * zeta - 1);
  const r1 = -zeta * omega + root;
  const r2 = -zeta * omega - root;
  const c1 = (velocity - r2 * dx) / (r1 - r2);
  const c2 = dx - c1;
  const e1 = Math.exp(r1 * dt);
  const e2 = Math.exp(r2 * dt);
  return {
    value: target + c1 * e1 + c2 * e2,
    velocity: c1 * r1 * e1 + c2 * r2 * e2,
  };
}

/**
 * Interpolates X across a horizontally wrapped cylinder [0, worldWidth)
 * along the shortest path so entities never flash across screen edges.
 */
export function lerpWrapped(
  prevX: number,
  currX: number,
  alpha: number,
  worldWidth = WORLD_WIDTH
): number {
  let dx = currX - prevX;
  if (dx > worldWidth / 2) dx -= worldWidth;
  if (dx < -worldWidth / 2) dx += worldWidth;
  let result = (prevX + dx * alpha) % worldWidth;
  if (result < 0) result += worldWidth;
  return result;
}

/**
 * Computes a safe oscillation center and amplitude strictly inside [minVal, maxVal]
 * so sinusoidal patrols and moving platforms never flat-spot against a hard clamp.
 */
export function fitOscillationBounds(
  base: number,
  range: number,
  minVal: number,
  maxVal: number
): { center: number; amplitude: number } {
  const maxHalfSpan = Math.max(0, (maxVal - minVal) / 2);
  const amplitude = Math.min(Math.max(0, range), maxHalfSpan);
  const center = clamp(base, minVal + amplitude, maxVal - amplitude);
  return { center, amplitude };
}
