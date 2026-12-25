import { afterEach, describe, expect, it, vi } from 'vitest';
import { InputController, screenTilt } from './input';
import { loadControlMode, saveControlMode } from '../storage';

function mobile(permission = vi.fn(async () => 'granted')) {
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
  const input = new InputController({} as HTMLCanvasElement, 'tilt', x => x);
  return { input, dispatch, window, permission };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('tilt and touch', () => {
  it('requests access inside the tap, uses phone orientation and resumes tilt after the last finger', async () => {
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
    expect(input.getInputState(0.02).steer).toBeGreaterThan(0.99);
    await input.requestMotionPermissionIfNeeded();
    expect(permission).toHaveBeenCalledTimes(1);
    input.setControlMode('touch');
    dispatch('deviceorientation', { gamma: 23 });
    expect(input.getInputState(0.2).steer).toBe(0);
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
    const { input, dispatch, permission } = mobile(vi.fn(async () => 'denied'));
    await expect(input.requestMotionPermissionIfNeeded()).resolves.toBe('touch');
    dispatch('pointerdown', { pointerId: 1, clientX: 390 });
    expect(input.getInputState(0.02).steer).toBe(1);
    dispatch('pointerup', { pointerId: 1 });
    permission.mockResolvedValue('granted');
    input.setControlMode('tilt');
    await input.requestMotionPermissionIfNeeded();
    vi.advanceTimersByTime(3000);
    expect(input.isMotionUnavailable()).toBe(true);
    input.setControlMode('tilt');
    await input.requestMotionPermissionIfNeeded();
    dispatch('deviceorientation', { gamma: -26 });
    expect(input.getInputState(0.3).steer).toBeLessThan(-0.99);
    vi.advanceTimersByTime(1000);
    expect(input.getInputState(0.1).steer).toBe(0);
  });

  it('does not mistake a v1 automatic fallback for an explicit opt-out', () => {
    mobile();
    const prefs = new Map([['ccc_control_mode_v1', 'touch']]);
    vi.stubGlobal('localStorage', { getItem: prefs.get.bind(prefs), setItem: prefs.set.bind(prefs) });
    expect(loadControlMode()).toBe('tilt');
    saveControlMode('touch');
    expect(loadControlMode()).toBe('touch');
  });
});
