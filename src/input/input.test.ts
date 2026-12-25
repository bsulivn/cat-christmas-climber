import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputController, screenTilt } from './input';
import { loadControlMode, saveControlMode } from '../storage';

function mobile(
  permission = vi.fn(async () => 'granted'),
  initialMode: 'touch' | 'motion' | 'both' = 'both'
) {
  const window = Object.assign(new EventTarget(), {
    ontouchstart: null,
    isSecureContext: true,
    DeviceOrientationEvent: { requestPermission: permission },
    screen: { orientation: { angle: 90 } },
    orientation: 0,
  });
  vi.stubGlobal('window', window);
  vi.stubGlobal('Element', class {});
  const dispatch = (type: string, values: object) =>
    window.dispatchEvent(Object.assign(new Event(type), values));
  const input = new InputController({} as HTMLCanvasElement, initialMode, x => x);
  return { input, dispatch, window, permission };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('tilt and touch', () => {
  it('requests access inside the tap, uses phone orientation and cleanly hands back to tilt after touch release', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { input, dispatch, permission } = mobile();
    const grant = input.requestMotionPermissionIfNeeded();
    expect(permission).toHaveBeenCalledTimes(1);
    await grant;
    dispatch('deviceorientation', { gamma: 26, beta: -17 });
    expect(input.getInputState(0.3).steer).toBeGreaterThan(0.99);
    dispatch('pointerdown', { pointerId: 1, clientX: 10 });
    expect(input.getInputState(0.02).steer).toBe(-1);
    dispatch('pointerdown', { pointerId: 2, clientX: 390 });
    expect(input.getInputState(0.02).steer).toBe(1);
    dispatch('pointercancel', { pointerId: 2 });
    expect(input.getInputState(0.02).steer).toBe(-1);
    dispatch('pointerup', { pointerId: 1 });
    // Releasing touch must NOT immediately snap back to opposite tilt
    expect(input.getInputState(0.02).steer).toBe(0);
    // After cooldown + intentional tilt (leveling through neutral then tilting right), tilt resumes smoothly
    vi.advanceTimersByTime(400);
    dispatch('deviceorientation', { gamma: 0, beta: -17 });
    expect(input.getInputState(0.02).steer).toBe(0);
    dispatch('deviceorientation', { gamma: 26, beta: -17 });
    expect(input.getInputState(0.3).steer).toBeGreaterThan(0.99);
    await input.requestMotionPermissionIfNeeded();
    expect(permission).toHaveBeenCalledTimes(1);
    input.setControlMode('touch');
    dispatch('deviceorientation', { gamma: 23 });
    expect(input.getInputState(0.2).steer).toBe(0);
  });

  it('never auto-switches direction on touch release when phone rests at an opposite tilt angle', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { input, dispatch } = mobile();
    await input.requestMotionPermissionIfNeeded();

    // Phone is held comfortably tilted +14° right while user steers left with touch
    dispatch('deviceorientation', { gamma: 14, beta: 0 });
    dispatch('pointerdown', { pointerId: 1, clientX: 40 });
    expect(input.getInputState(0.02).steer).toBe(-1);

    // User lifts finger: must stay 0 (coast smoothly), never snap right
    dispatch('pointerup', { pointerId: 1 });
    expect(input.getInputState(0.02).steer).toBe(0);

    // During cooldown, even with continued sensor readings at +14°, steer stays 0
    vi.advanceTimersByTime(200);
    dispatch('deviceorientation', { gamma: 14, beta: 0 });
    expect(input.getInputState(0.02).steer).toBe(0);

    // Even after cooldown, steady resting tilt (+14° ± small hand wobble) stays 0
    vi.advanceTimersByTime(300);
    dispatch('deviceorientation', { gamma: 16, beta: 0 });
    expect(input.getInputState(0.05).steer).toBe(0);

    // Once user intentionally tilts by >= 6° from the release angle, tilt smoothly re-engages
    dispatch('deviceorientation', { gamma: 22, beta: 0 });
    const reengaged = input.getInputState(0.02).steer;
    expect(reengaged).toBeGreaterThan(0);
    expect(reengaged).toBeLessThan(0.5); // smooth ramp from 0, not an instant snap
  });

  it('ignores small hand-hold tilt within deadzone and blocks tilt completely in touch mode', async () => {
    const { input, dispatch, permission } = mobile();
    await input.requestMotionPermissionIfNeeded();

    // Small resting tilt within 4.5° deadzone produces zero steer
    dispatch('deviceorientation', { gamma: 4, beta: 0 });
    expect(input.getInputState(0.3).steer).toBe(0);
    dispatch('deviceorientation', { gamma: -4, beta: 0 });
    expect(input.getInputState(0.3).steer).toBe(0);

    // Touch-only mode never lets tilt interfere after touch release and does not request motion
    input.setControlMode('touch');
    await expect(input.requestMotionPermissionIfNeeded()).resolves.toBe('touch');
    expect(permission).toHaveBeenCalledTimes(1);
    dispatch('deviceorientation', { gamma: 25, beta: 0 });
    dispatch('devicemotion', { accelerationIncludingGravity: { x: 6, y: 0, z: -8 } });
    expect(input.getInputState(0.3).steer).toBe(0);
    dispatch('pointerdown', { pointerId: 1, clientX: 30 });
    expect(input.getInputState(0.02).steer).toBe(-1);
    dispatch('pointerup', { pointerId: 1 });
    expect(input.getInputState(0.02).steer).toBe(0);
    // Desktop keyboard still works in touch mode
    dispatch('keydown', { code: 'ArrowRight' });
    expect(input.getInputState(0.02).steer).toBe(1);
    dispatch('keyup', { code: 'ArrowRight' });
  });

  it('ignores canvas touch steering in motion-only mode while keeping tilt and keyboard active', async () => {
    const { input, dispatch, permission } = mobile(vi.fn(async () => 'granted'), 'motion');
    await expect(input.requestMotionPermissionIfNeeded()).resolves.toBe('motion');
    expect(permission).toHaveBeenCalledTimes(1);

    // Tilt works normally
    dispatch('deviceorientation', { gamma: 26, beta: 0 });
    expect(input.getInputState(0.3).steer).toBeGreaterThan(0.99);

    // Canvas touch pointers are completely ignored in motion-only mode
    dispatch('pointerdown', { pointerId: 1, clientX: 10 });
    expect(input.getInputState(0.05).steer).toBeGreaterThan(0.99);
    dispatch('pointermove', { pointerId: 1, clientX: 20 });
    expect(input.getInputState(0.05).steer).toBeGreaterThan(0.99);
    dispatch('pointerup', { pointerId: 1 });
    // Still driven by tilt (no touch-release lock triggered)
    expect(input.getInputState(0.05).steer).toBeGreaterThan(0.99);

    // Desktop keyboard still works as a fallback
    dispatch('keydown', { code: 'ArrowLeft' });
    expect(input.getInputState(0.02).steer).toBe(-1);
    dispatch('keyup', { code: 'ArrowLeft' });
  });

  it('clears active pointers and tilt lock when switching from both to motion-only', async () => {
    const { input, dispatch } = mobile(vi.fn(async () => 'granted'), 'both');
    await input.requestMotionPermissionIfNeeded();
    dispatch('deviceorientation', { gamma: 20, beta: 0 });
    dispatch('pointerdown', { pointerId: 1, clientX: 10 });
    expect(input.getInputState(0.02).steer).toBe(-1);

    // Switch directly to motion-only while pointer was down
    input.setControlMode('motion');
    expect(input.getInputState(0.3).steer).toBeGreaterThan(0.5);
  });

  it('rotates steering axes and ignores nulls', () => {
    expect(screenTilt(20, -5, 90)).toBe(-5);
    expect(screenTilt(20, -5, 270)).toBe(5);
    expect(screenTilt(20, -5, 180)).toBe(-20);
    expect(screenTilt(null, 20, 0)).toBeNull();
    expect(screenTilt(20, NaN, 90)).toBeNull();
  });

  it('uses motion when orientation is missing, then lets orientation take over', async () => {
    const { input, dispatch } = mobile();
    await input.requestMotionPermissionIfNeeded();
    dispatch('deviceorientation', { gamma: null });
    dispatch('devicemotion', { accelerationIncludingGravity: { x: -4, y: 2, z: -8 } });
    expect(input.getInputState(0.3).steer).toBeLessThan(-0.8);
    dispatch('deviceorientation', { gamma: 26 });
    dispatch('devicemotion', { accelerationIncludingGravity: { x: -4, y: 2, z: -8 } });
    expect(input.getInputState(0.3).steer).toBeGreaterThan(0.99);
  });

  it('keeps touch on denial and allows retry after a silent sensor', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { input, dispatch, permission } = mobile(vi.fn(async () => 'denied'), 'motion');
    await expect(input.requestMotionPermissionIfNeeded()).resolves.toBe('touch');
    expect(input.isMotionUnavailable()).toBe(true);
    dispatch('pointerdown', { pointerId: 1, clientX: 390 });
    expect(input.getInputState(0.02).steer).toBe(1);
    dispatch('pointerup', { pointerId: 1 });
    permission.mockResolvedValue('granted');
    input.setControlMode('both');
    await expect(input.requestMotionPermissionIfNeeded()).resolves.toBe('both');
    vi.advanceTimersByTime(3000);
    expect(input.isMotionUnavailable()).toBe(true);
    input.setControlMode('both');
    await input.requestMotionPermissionIfNeeded();
    dispatch('deviceorientation', { gamma: -26 });
    expect(input.getInputState(0.3).steer).toBeLessThan(-0.99);
    vi.advanceTimersByTime(1000);
    expect(input.getInputState(0.1).steer).toBe(0);
  });

  it('migrates legacy tilt preference to both and preserves explicit control modes', () => {
    mobile();
    const prefs = new Map([['ccc_control_mode_v1', 'touch']]);
    vi.stubGlobal('localStorage', { getItem: prefs.get.bind(prefs), setItem: prefs.set.bind(prefs) });
    // v1 fallback is not treated as an explicit opt-out
    expect(loadControlMode()).toBe('both');
    // Legacy v2 'tilt' maps to 'both'
    prefs.set('ccc_control_mode_v2', 'tilt');
    expect(loadControlMode()).toBe('both');
    // Explicit modes round-trip cleanly
    saveControlMode('touch');
    expect(loadControlMode()).toBe('touch');
    saveControlMode('motion');
    expect(loadControlMode()).toBe('motion');
    saveControlMode('both');
    expect(loadControlMode()).toBe('both');
  });
});
