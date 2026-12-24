import type { ControlMode, InputState } from '../game/types';

interface DeviceOrientationEventiOS extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export class InputController {
  private controlMode: ControlMode;
  private keys = new Set<string>();
  private tiltSteer = 0;
  private tiltSupported = false;
  private tiltListening = false;
  private pointerDown = false;
  private dragTargetX: number | null = null;
  private tapSteer = 0;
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
    this.bindEvents();
  }

  getControlMode(): ControlMode {
    return this.controlMode;
  }

  setControlMode(mode: ControlMode): void {
    this.controlMode = mode;
    if (mode === 'tilt') {
      this.startTiltListener();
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
    const deadzone = 2.5;
    const maxTilt = 26;
    const g = e.gamma;
    if (Math.abs(g) < deadzone) {
      this.tiltSteer = 0;
    } else {
      const signed = Math.sign(g) * ((Math.abs(g) - deadzone) / (maxTilt - deadzone));
      this.tiltSteer = Math.max(-1, Math.min(1, signed));
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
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
    this.pointerDown = true;
    const worldX = this.clientXToWorldX(e.clientX);
    this.dragTargetX = worldX;
    this.tapSteer = worldX < 200 ? -1 : 1;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.dragTargetX = this.clientXToWorldX(e.clientX);
  };

  private handlePointerUp = (): void => {
    this.pointerDown = false;
    this.dragTargetX = null;
    this.tapSteer = 0;
  };

  getInputState(): InputState {
    // Keyboard always works on desktop
    let keySteer = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) keySteer -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) keySteer += 1;
    if (keySteer !== 0) {
      return { steer: keySteer, dragTargetX: null };
    }

    // Active pointer drag always works as immediate tactile control
    if (this.pointerDown && this.dragTargetX !== null) {
      return { steer: this.tapSteer, dragTargetX: this.dragTargetX };
    }

    // Tilt mode when active and receiving gyro data
    if (this.controlMode === 'tilt' && this.tiltSupported) {
      return { steer: this.tiltSteer, dragTargetX: null };
    }

    return { steer: 0, dragTargetX: null };
  }
}
