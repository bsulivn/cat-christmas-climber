import { WORLD_WIDTH } from '../game/constants';
import { clamp, damp } from '../game/motion';
import type { ControlMode, InputState } from '../game/types';

interface DeviceOrientationEventiOS extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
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

export class InputController {
  private controlMode: ControlMode;
  private keys = new Set<string>();
  private rawTiltSteer = 0;
  private smoothedTiltSteer = 0;
  private tiltSupported = false;
  private tiltListening = false;
  private activePointers: ActivePointer[] = [];
  private lastSampleTime = 0;
  private clientXToWorldX: (clientX: number) => number;
  private canvas: HTMLCanvasElement;

  constructor(
    canvas: HTMLCanvasElement,
    initialMode: ControlMode,
    clientXToWorldX: (clientX: number) => number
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

  setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
    if (mode === 'tilt') {
      this.startTiltListener();
    } else {
      this.rawTiltSteer = 0;
      this.smoothedTiltSteer = 0;
    }
  }

  /**
   * Requests iOS 13+ DeviceOrientationEvent permission cleanly inside a user tap.
   * Falls back to 'touch' mode if permission is denied or unavailable.
   */
  async requestMotionPermissionIfNeeded(): Promise<ControlMode> {
    if (this.controlMode !== 'tilt') {
      return this.controlMode;
    }

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      this.controlMode = 'touch';
      return 'touch';
    }

    const DOE = DeviceOrientationEvent as unknown as DeviceOrientationEventiOS;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const result = await DOE.requestPermission();
        if (result === 'granted') {
          this.startTiltListener();
          return 'tilt';
        }
        this.controlMode = 'touch';
        return 'touch';
      } catch {
        this.controlMode = 'touch';
        return 'touch';
      }
    }

    // Android / non-iOS browsers
    this.startTiltListener();
    return 'tilt';
  }

  private startTiltListener(): void {
    if (this.tiltListening || typeof window === 'undefined') return;
    this.tiltListening = true;
    window.addEventListener('deviceorientation', this.handleDeviceOrientation, true);
  }

  private handleDeviceOrientation = (e: DeviceOrientationEvent): void => {
    if (e.gamma === null || !Number.isFinite(e.gamma)) return;
    this.tiltSupported = true;
    // gamma is left/right tilt in degrees [-90, 90]
    const deadzone = 2.2;
    const maxTilt = 26;
    const g = e.gamma;
    if (Math.abs(g) < deadzone) {
      this.rawTiltSteer = 0;
    } else {
      const linear = clamp((Math.abs(g) - deadzone) / (maxTilt - deadzone), 0, 1);
      // Gentle response curve for micro-precision near center, confident edge speed
      const curved = Math.pow(linear, 1.3);
      this.rawTiltSteer = Math.sign(g) * curved;
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    // Listen on window so edge touches outside a narrow desktop/tablet canvas still work,
    // while ignoring clicks/taps on interactive UI controls (buttons, inputs, overlays).
    window.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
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
    if (this.isInteractiveTarget(e.target)) return;
    const worldX = this.clientXToWorldX(e.clientX);
    this.activePointers = this.activePointers.filter((p) => p.id !== e.pointerId);
    this.activePointers.push({ id: e.pointerId, worldX });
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
    this.activePointers = this.activePointers.filter((p) => p.id !== e.pointerId);
  };

  private clearPointers = (): void => {
    this.activePointers = [];
  };

  /**
   * Advances smooth low-pass input filters and returns the current InputState.
   * Passing `dt` explicitly allows deterministic testing; otherwise uses wall clock.
   */
  getInputState(dtOverride?: number): InputState {
    let dt = dtOverride;
    if (dt === undefined) {
      const now = typeof performance !== 'undefined' ? performance.now() : this.lastSampleTime;
      dt = Math.min(0.05, Math.max(0, (now - this.lastSampleTime) / 1000));
      this.lastSampleTime = now;
    }

    // Smooth tilt with responsive low-pass filter to eliminate gyro micro-jitter
    this.smoothedTiltSteer = damp(this.smoothedTiltSteer, this.rawTiltSteer, 22, dt);
    if (Math.abs(this.smoothedTiltSteer) < 0.004 && this.rawTiltSteer === 0) {
      this.smoothedTiltSteer = 0;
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
    if (this.activePointers.length > 0) {
      const latest = this.activePointers[this.activePointers.length - 1];
      return {
        steer: touchWorldXToSteer(latest.worldX, WORLD_WIDTH),
        dragTargetX: null,
      };
    }

    // Tilt mode when active and receiving gyro data
    if (this.controlMode === 'tilt' && this.tiltSupported) {
      return { steer: this.smoothedTiltSteer, dragTargetX: null };
    }

    return { steer: 0, dragTargetX: null };
  }
}
