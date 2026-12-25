import { WORLD_WIDTH } from '../game/constants';
import { clamp, damp } from '../game/motion';
import type { ControlMode, InputState } from '../game/types';

type MotionPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

function screenAngle(): number {
  // WebKit can report a desktop screen angle for a portrait phone viewport.
  const angle = window.orientation ?? window.screen?.orientation?.angle ?? 0;
  return (angle + 360) % 360;
}

// The screen's horizontal axis rotates with the device.
export function screenTilt(gamma: number | null, beta: number | null, angle: number): number | null {
  const axis = angle === 90 || angle === 270 ? beta : gamma;
  if (axis === null || !Number.isFinite(axis)) return null;
  return angle === 180 || angle === 270 ? -axis : axis;
}

interface ActivePointer {
  id: number;
  worldX: number;
}

/**
 * Pure helper mapping a world X touch coordinate to left (-1) or right (+1) steering.
 */
export function touchWorldXToSteer(worldX: number, worldWidth = WORLD_WIDTH): -1 | 1 {
  return worldX < worldWidth / 2 ? -1 : 1;
}

const TILT_DEADZONE_DEG = 4.5;
const TILT_MAX_DEG = 26;
const TOUCH_RELEASE_COOLDOWN_MS = 350;
const TILT_REENGAGE_DELTA_DEG = 6;

export class InputController {
  private controlMode: ControlMode;
  private keys = new Set<string>();
  private rawTiltDeg: number | null = null;
  private rawTiltSteer = 0;
  private smoothedTiltSteer = 0;
  private lastOrientation = -Infinity;
  private lastTilt = -Infinity;
  private touchReleaseTime = -Infinity;
  private tiltLatchDeg: number | null = null;
  private tiltLockedUntilIntentional = false;
  private permissionPending?: Promise<ControlMode>;
  private noDataTimer?: ReturnType<typeof setTimeout>;
  private motionUnavailable = false;
  private tiltListening = false;
  private activePointers: ActivePointer[] = [];
  private lastSampleTime = 0;
  private clientXToWorldX: (clientX: number) => number;
  private canvas: HTMLCanvasElement;

  constructor(
    canvas: HTMLCanvasElement,
    initialMode: ControlMode,
    clientXToWorldX: (clientX: number) => number,
    private onMotionChange: () => void = () => {}
  ) {
    this.canvas = canvas;
    this.controlMode = initialMode;
    this.clientXToWorldX = clientXToWorldX;
    this.lastSampleTime = typeof performance !== 'undefined' ? performance.now() : 0;
    this.bindEvents();
  }

  getControlMode(): ControlMode {
    return this.controlMode;
  }

  isMotionUnavailable(): boolean {
    return this.motionUnavailable;
  }

  private usesMotion(mode: ControlMode = this.controlMode): boolean {
    return mode === 'motion' || mode === 'both';
  }

  private usesTouch(mode: ControlMode = this.controlMode): boolean {
    return mode === 'touch' || mode === 'both';
  }

  setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
    this.motionUnavailable = false;
    if (!this.usesMotion(mode)) {
      clearTimeout(this.noDataTimer);
      window.removeEventListener('deviceorientation', this.handleDeviceOrientation);
      window.removeEventListener('devicemotion', this.handleDeviceMotion);
      this.tiltListening = false;
      this.resetTilt();
    }
    if (!this.usesTouch(mode)) {
      this.activePointers = [];
      this.tiltLockedUntilIntentional = false;
      this.tiltLatchDeg = null;
    }
  }

  private resetTilt(): void {
    this.rawTiltDeg = null;
    this.rawTiltSteer = this.smoothedTiltSteer = 0;
    this.lastOrientation = this.lastTilt = -Infinity;
    this.touchReleaseTime = -Infinity;
    this.tiltLatchDeg = null;
    this.tiltLockedUntilIntentional = false;
  }

  // Call directly from the Play or Motion/Both tap, before any await or audio setup.
  requestMotionPermissionIfNeeded(): Promise<ControlMode> {
    if (!this.usesMotion() || this.tiltListening) return Promise.resolve(this.controlMode);
    return this.permissionPending ??= this.enableTilt().finally(() => { this.permissionPending = undefined; });
  }

  private async enableTilt(): Promise<ControlMode> {
    const orientation = window.DeviceOrientationEvent as MotionPermission | undefined;
    const motion = window.DeviceMotionEvent as MotionPermission | undefined;
    const api = orientation?.requestPermission ? orientation : motion;
    try {
      if (window.isSecureContext === false || (!orientation && !motion) ||
          (api?.requestPermission && await api.requestPermission() !== 'granted')) {
        return this.fallbackToTouch();
      }
    } catch {
      return this.fallbackToTouch();
    }
    if (!this.usesMotion()) return this.controlMode;
    this.tiltListening = true;
    window.addEventListener('deviceorientation', this.handleDeviceOrientation);
    window.addEventListener('devicemotion', this.handleDeviceMotion);
    // Some browsers expose both APIs but send only null readings.
    this.noDataTimer = setTimeout(() => {
      if (this.lastTilt === -Infinity) this.fallbackToTouch();
    }, 2500);
    return this.controlMode;
  }

  private fallbackToTouch(): ControlMode {
    this.setControlMode('touch');
    this.motionUnavailable = true;
    this.onMotionChange();
    return 'touch';
  }

  private handleDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (!this.usesMotion()) return;
    const tilt = screenTilt(e.gamma, e.beta, screenAngle());
    if (tilt === null) return;
    this.lastOrientation = performance.now();
    this.applyTilt(tilt);
  };

  private handleDeviceMotion = (e: DeviceMotionEvent): void => {
    if (!this.usesMotion()) return;
    // Use gravity when the browser supplies motion but no usable orientation.
    if (performance.now() - this.lastOrientation < 350) return;
    const gravity = e.accelerationIncludingGravity;
    if (!gravity) return;
    const { x, y, z } = gravity;
    const axis = screenTilt(x, y === null ? null : -y, screenAngle());
    if (axis === null) return;
    // Face-up gravity is negative on iOS and positive on Android.
    const sign = z !== null && Math.abs(z) > 1 ? -Math.sign(z) :
      (typeof (window.DeviceMotionEvent as MotionPermission | undefined)?.requestPermission === 'function' ? 1 : -1);
    this.applyTilt(Math.asin(clamp(sign * axis / 9.81, -1, 1)) * 180 / Math.PI);
  };

  private applyTilt(g: number): void {
    if (this.lastTilt === -Infinity) clearTimeout(this.noDataTimer);
    this.lastTilt = performance.now();
    this.rawTiltDeg = g;
    if (Math.abs(g) < TILT_DEADZONE_DEG) {
      this.rawTiltSteer = 0;
    } else {
      const linear = clamp((Math.abs(g) - TILT_DEADZONE_DEG) / (TILT_MAX_DEG - TILT_DEADZONE_DEG), 0, 1);
      // Gentle response curve for micro-precision near center, confident edge speed
      const curved = Math.pow(linear, 1.3);
      this.rawTiltSteer = Math.sign(g) * curved;
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    // Listen on window so edge touches outside a narrow desktop/tablet canvas still work,
    // while ignoring clicks/taps on interactive UI controls (buttons, inputs, overlays).
    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    window.addEventListener('lostpointercapture', this.handlePointerUp);
    window.addEventListener('blur', this.clearPointers);
  }

  private isInteractiveTarget(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false;
    return target.closest('button, input, a, .overlay-panel') !== null;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'KeyA' ||
      e.code === 'KeyD'
    ) {
      this.keys.add(e.code);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.usesTouch()) return;
    if (this.isInteractiveTarget(e.target)) return;
    const worldX = this.clientXToWorldX(e.clientX);
    this.activePointers = this.activePointers.filter((p) => p.id !== e.pointerId);
    this.activePointers.push({ id: e.pointerId, worldX });
    this.smoothedTiltSteer = 0;
    if (e.target === this.canvas && typeof this.canvas.setPointerCapture === 'function') {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported for synthetic events
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const ptr = this.activePointers.find((p) => p.id === e.pointerId);
    if (!ptr) return;
    ptr.worldX = this.clientXToWorldX(e.clientX);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const hadPointers = this.activePointers.length > 0;
    this.activePointers = this.activePointers.filter((p) => p.id !== e.pointerId);
    if (hadPointers && this.activePointers.length === 0) {
      this.onLastPointerReleased();
    }
  };

  private onLastPointerReleased(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : this.lastSampleTime;
    this.smoothedTiltSteer = 0;
    this.touchReleaseTime = now;
    if (this.lastTilt !== -Infinity && now - this.lastTilt > 750) {
      this.rawTiltDeg = null;
      this.rawTiltSteer = 0;
      this.lastOrientation = this.lastTilt = -Infinity;
    }
    this.tiltLatchDeg = this.rawTiltDeg;
    this.tiltLockedUntilIntentional = true;
  }

  private clearPointers = (): void => {
    this.activePointers = [];
    this.keys.clear();
    this.resetTilt();
  };

  /**
   * Advances smooth low-pass input filters and returns the current InputState.
   * Passing `dt` explicitly allows deterministic testing; otherwise uses wall clock.
   */
  getInputState(dtOverride?: number): InputState {
    const now = typeof performance !== 'undefined' ? performance.now() : this.lastSampleTime;
    let dt = dtOverride;
    if (dt === undefined) {
      dt = Math.min(0.05, Math.max(0, (now - this.lastSampleTime) / 1000));
      this.lastSampleTime = now;
    }

    if (this.lastTilt !== -Infinity && now - this.lastTilt > 750) {
      this.resetTilt();
    }

    const hasTouch = this.usesTouch() && this.activePointers.length > 0;
    if (hasTouch) {
      this.smoothedTiltSteer = 0;
    } else if (this.usesMotion()) {
      if (this.controlMode === 'both' && this.tiltLockedUntilIntentional) {
        const cooldownDone = now - this.touchReleaseTime >= TOUCH_RELEASE_COOLDOWN_MS;
        if (cooldownDone && this.rawTiltDeg !== null) {
          const returnedToNeutral = Math.abs(this.rawTiltDeg) <= TILT_DEADZONE_DEG;
          const movedIntentionally =
            this.tiltLatchDeg === null ||
            Math.abs(this.rawTiltDeg - this.tiltLatchDeg) >= TILT_REENGAGE_DELTA_DEG;
          if (returnedToNeutral || movedIntentionally) {
            this.tiltLockedUntilIntentional = false;
            this.tiltLatchDeg = null;
          }
        }
      }

      const locked = this.controlMode === 'both' && this.tiltLockedUntilIntentional;
      const targetTiltSteer = locked ? 0 : this.rawTiltSteer;
      // Smooth tilt with responsive low-pass filter to eliminate gyro micro-jitter
      this.smoothedTiltSteer = damp(this.smoothedTiltSteer, targetTiltSteer, 18, dt);
      if (Math.abs(this.smoothedTiltSteer) < 0.004 && targetTiltSteer === 0) {
        this.smoothedTiltSteer = 0;
      }
    }

    // Keyboard always works on desktop
    let keySteer = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) keySteer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) keySteer += 1;
    if (keySteer !== 0) {
      return { steer: keySteer, dragTargetX: null };
    }

    // Multi-touch safe left/right half steering:
    // Holding the left half ALWAYS moves left (including wrapping across the left edge);
    // holding the right half ALWAYS moves right. Sliding across center flips immediately,
    // and pressing a second thumb overrides until released.
    if (hasTouch) {
      const latest = this.activePointers[this.activePointers.length - 1];
      return {
        steer: touchWorldXToSteer(latest.worldX, WORLD_WIDTH),
        dragTargetX: null,
      };
    }

    // Motion / Both mode when active and receiving gyro data
    if (this.usesMotion()) {
      return { steer: this.smoothedTiltSteer, dragTargetX: null };
    }

    return { steer: 0, dragTargetX: null };
  }
}
