import {
  BOUNCE_VELOCITY,
  DEFAULT_VIEW_HEIGHT,
  GAME_SPEED_SCALE,
  JETPACK_BONUS_SCORE,
  JETPACK_DURATION,
  JETPACK_VELOCITY,
  ORNAMENT_BONUS_SCORE,
  ORNAMENT_VELOCITY,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  SCORE_PER_PIXEL,
  SPRING_BONUS_SCORE,
  SPRING_VELOCITY,
  STOMP_BONUS_SCORE,
  STOMP_VELOCITY,
  WORLD_WIDTH,
} from './constants';
import {
  createGeneratorState,
  createStarterPlatforms,
  generateUpTo,
  type GeneratorState,
} from './generator';
import {
  FIXED_DT,
  MAX_FRAME_DT,
  clamp,
  damp,
  easeOutCubic,
  stepSpring,
} from './motion';
import {
  checkHazardCollision,
  checkPlatformLanding,
  stepHazardMotion,
  stepPlatformMotion,
  stepPlayerPhysics,
  stepPlayerSecondaryAnimation,
} from './physics';
import type {
  BoostTrailPoint,
  CatId,
  DeathReport,
  FloatingText,
  GameEvents,
  GameMode,
  GameSnapshot,
  Hazard,
  InputState,
  Particle,
  Platform,
  Player,
} from './types';

export class GameEngine {
  mode: GameMode = 'title';
  viewHeight = DEFAULT_VIEW_HEIGHT;
  cameraY = 0;
  prevCameraY = 0;
  cameraVy = 0;
  cameraTargetY = 0;
  cameraLookahead = 0;
  originY = 0;
  score = 0;
  bonusScore = 0;
  bestScore = 0;
  hasBeatenBestThisRun = false;
  deathReport: DeathReport | null = null;
  elapsed = 0;
  prevElapsed = 0;

  // Fixed-timestep accumulator & interpolation alpha [0, 1]
  renderAlpha = 1;
  private accumulator = 0;

  // Micro screen-shake state
  shakeX = 0;
  shakeY = 0;
  prevShakeX = 0;
  prevShakeY = 0;
  private shakeIntensity = 0;
  private shakeTime = 0;

  player: Player;
  platforms: Platform[] = [];
  hazards: Hazard[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];
  boostTrail: BoostTrailPoint[] = [];

  private boostTrailAccum = 0;
  private sparkleAccum = 0;
  private genState: GeneratorState;
  private events: GameEvents;

  constructor(bestScore: number, catId: CatId, events: GameEvents = {}) {
    this.bestScore = bestScore;
    this.events = events;
    this.originY = this.viewHeight - 130;
    this.genState = createGeneratorState(this.originY);
    this.player = this.createPlayer(catId);
    this.resetWorld(catId, 'title');
  }

  private createPlayer(catId: CatId): Player {
    const startX = WORLD_WIDTH / 2;
    const startY = this.originY - 6;
    return {
      x: startX,
      y: startY,
      prevX: startX,
      prevY: startY,
      vx: 0,
      vy: BOUNCE_VELOCITY * 0.72,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      facing: 1,
      facingScale: 1,
      prevFacingScale: 1,
      facingVel: 0,
      tilt: 0,
      prevTilt: 0,
      tiltVel: 0,
      catId,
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
    };
  }

  setViewHeight(viewHeight: number): void {
    const clamped = Math.max(540, Math.min(920, viewHeight));
    if (this.mode === 'title') {
      const delta = clamped - this.viewHeight;
      this.viewHeight = clamped;
      this.originY += delta;
      this.cameraY = 0;
      this.prevCameraY = 0;
      this.cameraTargetY = 0;
      this.cameraVy = 0;
      this.resetWorld(this.player.catId, 'title');
    } else {
      this.viewHeight = clamped;
    }
  }

  setCat(catId: CatId): void {
    this.player.catId = catId;
  }

  resetWorld(catId: CatId = this.player.catId, nextMode: GameMode = 'playing'): void {
    this.mode = nextMode;
    this.originY = this.viewHeight - 130;
    this.cameraY = 0;
    this.prevCameraY = 0;
    this.cameraVy = 0;
    this.cameraTargetY = 0;
    this.cameraLookahead = 0;
    this.shakeIntensity = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.prevShakeX = 0;
    this.prevShakeY = 0;
    this.accumulator = 0;
    this.renderAlpha = 1;
    this.prevElapsed = this.elapsed;
    this.score = 0;
    this.bonusScore = 0;
    this.hasBeatenBestThisRun = false;
    this.deathReport = null;
    this.particles = [];
    this.floatingTexts = [];
    this.boostTrail = [];
    this.boostTrailAccum = 0;
    this.sparkleAccum = 0;
    this.hazards = [];
    this.genState = createGeneratorState(this.originY);
    this.platforms = createStarterPlatforms(this.genState, this.originY);
    this.player = this.createPlayer(catId);
    this.player.vy = BOUNCE_VELOCITY;
  }

  startGame(catId: CatId = this.player.catId): void {
    this.resetWorld(catId, 'playing');
    this.player.squash = 0.22;
    this.player.squashVel = -4.2;
    if (this.platforms[0]) {
      this.platforms[0].bounceAnim = 1;
      this.platforms[0].bounceOffset = 1.5;
      this.platforms[0].bounceVel = 140;
    }
    this.events.onBounce?.();
  }

  pause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.accumulator = 0;
    }
  }

  resume(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
      this.accumulator = 0;
    }
  }

  getSnapshot(): GameSnapshot {
    return {
      mode: this.mode,
      score: Math.floor(this.score),
      bestScore: Math.floor(this.bestScore),
      heightMeters: Math.max(0, Math.floor((this.originY - this.player.y) / 28)),
      catId: this.player.catId,
      isNewBest: this.hasBeatenBestThisRun,
      deathCause: this.deathReport?.cause ?? null,
      deathReport: this.deathReport,
    };
  }

  addShake(intensity: number): void {
    this.shakeIntensity = Math.min(10, Math.max(this.shakeIntensity, intensity));
  }

  /**
   * Advances the simulation using a fixed-timestep accumulator (120Hz)
   * and updates `renderAlpha` in [0, 1) for silky interpolated rendering.
   */
  update(frameDt: number, input: InputState): void {
    if (this.mode === 'paused') {
      return;
    }

    const safeDt = Math.min(MAX_FRAME_DT, Math.max(0, frameDt));
    this.accumulator += safeDt;

    while (this.accumulator + 1e-9 >= FIXED_DT) {
      this.stepFixed(FIXED_DT, input);
      this.accumulator = Math.max(0, this.accumulator - FIXED_DT);
    }

    this.renderAlpha = clamp(this.accumulator / FIXED_DT, 0, 1);
  }

  /**
   * Executes one deterministic fixed-timestep tick.
   */
  stepFixed(dt: number, input: InputState): void {
    this.prevElapsed = this.elapsed;
    this.elapsed += dt;
    this.prevCameraY = this.cameraY;
    this.prevShakeX = this.shakeX;
    this.prevShakeY = this.shakeY;

    if (this.mode === 'title') {
      this.updateTitlePreview(dt);
      this.stepShake(dt);
      return;
    }

    if (this.mode !== 'playing') {
      this.updateParticles(dt);
      this.updateBoostTrail(dt);
      this.stepShake(dt);
      return;
    }

    // Step player physics & secondary animation
    const prevY = stepPlayerPhysics(this.player, input, dt, WORLD_WIDTH);

    // Star Boost velocity, ribbon trail & sparkle cadence
    if (this.player.jetpackTimer > 0) {
      this.player.vy = JETPACK_VELOCITY;
      this.boostTrailAccum += dt;
      while (this.boostTrailAccum >= 0.014) {
        this.boostTrailAccum -= 0.014;
        this.boostTrail.push({
          x: this.player.x,
          y: this.player.y - 16,
          age: 0,
          maxAge: 0.34,
        });
      }
      this.sparkleAccum += dt;
      while (this.sparkleAccum >= 0.024) {
        this.sparkleAccum -= 0.024;
        this.spawnSparkle(
          this.player.x + (Math.random() - 0.5) * 24,
          this.player.y - 6
        );
      }
    } else {
      this.boostTrailAccum = 0;
      this.sparkleAccum = 0;
    }

    // Step platforms & check landings
    for (const plat of this.platforms) {
      stepPlatformMotion(plat, dt, WORLD_WIDTH);

      if (checkPlatformLanding(this.player, prevY, plat, WORLD_WIDTH)) {
        this.handlePlatformLand(plat);
      }
    }

    // Step hazards & check collisions
    for (const hazard of this.hazards) {
      stepHazardMotion(hazard, dt, WORLD_WIDTH);
      const hit = checkHazardCollision(this.player, prevY, hazard, WORLD_WIDTH);
      if (hit === 'stomp') {
        hazard.defeated = true;
        hazard.defeatVy = -90;
        if (this.player.jetpackTimer <= 0) {
          this.player.vy = STOMP_VELOCITY;
          this.player.squash = 0.22;
          this.player.squashVel = -5.4;
        }
        this.addShake(5.2);
        this.bonusScore += STOMP_BONUS_SCORE;
        this.spawnBurst(hazard.x, hazard.y, '#f5c43d', 14, 'star');
        this.addFloatingText(hazard.x, hazard.y - 18, `+${STOMP_BONUS_SCORE}!`, '#ffdf7e');
        this.events.onStomp?.();
      } else if (hit === 'hit') {
        this.addShake(7.0);
        this.triggerGameOver({
          cause: hazard.kind === 'gingerbread' ? 'gingerbread' : 'ornament',
          impactX: hazard.x * 0.65 + this.player.x * 0.35,
          impactY: hazard.y * 0.65 + (this.player.y - this.player.height * 0.5) * 0.35,
        });
        return;
      }
    }

    // Critically-damped spring upward-only camera with subtle velocity lookahead
    const lookaheadThreshold = 420 * GAME_SPEED_SCALE;
    const lookaheadSpan = 700 * GAME_SPEED_SCALE;
    const rawLookahead =
      this.player.vy < -lookaheadThreshold
        ? clamp((-this.player.vy - lookaheadThreshold) / lookaheadSpan, 0, 1) *
          (this.viewHeight * 0.085)
        : 0;
    this.cameraLookahead = damp(this.cameraLookahead, rawLookahead, 8, dt);

    const desiredCameraY = this.player.y - this.viewHeight * 0.43 - this.cameraLookahead;
    if (desiredCameraY < this.cameraTargetY) {
      this.cameraTargetY = desiredCameraY;
    }

    const camOmega = this.player.jetpackTimer > 0 ? 17.5 : 13.5;
    const camRes = stepSpring(
      this.cameraY,
      this.cameraVy,
      this.cameraTargetY,
      camOmega,
      1.0,
      dt
    );
    this.cameraY = camRes.value;
    this.cameraVy = camRes.velocity;

    // Prevent player from visually outrunning upper viewport headroom during fast launches
    const maxCameraY = this.player.y - this.viewHeight * 0.16;
    if (this.cameraY > maxCameraY) {
      this.cameraY = maxCameraY;
      if (this.cameraVy > 0) this.cameraVy = 0;
    }

    // Score update
    const climbScore = Math.max(0, (this.originY - this.player.y) * SCORE_PER_PIXEL);
    const totalScore = Math.floor(climbScore + this.bonusScore);
    if (totalScore > this.score) {
      const prevBest = this.bestScore;
      this.score = totalScore;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        if (!this.hasBeatenBestThisRun && prevBest > 0) {
          this.hasBeatenBestThisRun = true;
          this.spawnBurst(this.player.x, this.player.y - 30, '#f5c43d', 18, 'star');
          this.addFloatingText(WORLD_WIDTH / 2, this.cameraY + 120, 'NEW BEST!', '#ffe078');
          this.events.onHighScore?.();
        } else if (prevBest === 0) {
          this.hasBeatenBestThisRun = true;
        }
      }
    }

    // Generate new platforms above camera
    const { platforms: newPlats, hazards: newHazards } = generateUpTo(
      this.genState,
      this.cameraY - 340,
      this.originY
    );
    if (newPlats.length > 0) this.platforms.push(...newPlats);
    if (newHazards.length > 0) {
      // Skip spawning hazards right above the player during/just after a star boost
      const filteredHazards =
        this.player.jetpackTimer > 0 || this.player.invincibleTimer > 0
          ? newHazards.filter((h) => h.y < this.player.y - 420)
          : newHazards;
      this.hazards.push(...filteredHazards);
    }

    // Cull entities below camera
    const cullY = this.cameraY + this.viewHeight + 120;
    this.platforms = this.platforms.filter((p) => p.y < cullY && p.fadeAlpha > 0);
    this.hazards = this.hazards.filter((h) => h.y < cullY + 100 && (h.fadeAlpha ?? 1) > 0);

    // Particles, boost trail, floating text & shake
    this.updateParticles(dt);
    this.updateBoostTrail(dt);
    this.stepShake(dt);

    // Check fall below screen
    if (this.player.y - this.player.height > this.cameraY + this.viewHeight + 24) {
      this.triggerGameOver({ cause: 'fall' });
    }
  }

  private stepShake(dt: number): void {
    this.shakeTime += dt;
    const boostRumble =
      this.mode === 'playing' && this.player.jetpackTimer > 0 ? 0.65 : 0;
    const amp = this.shakeIntensity + boostRumble;
    if (amp > 0.03) {
      this.shakeX =
        (Math.sin(this.shakeTime * 57) * 0.62 +
          Math.sin(this.shakeTime * 97 + 1.3) * 0.38) *
        amp;
      this.shakeY =
        (Math.cos(this.shakeTime * 63 + 0.7) * 0.62 +
          Math.sin(this.shakeTime * 107 + 2.1) * 0.38) *
        amp;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    this.shakeIntensity *= Math.exp(-15 * dt);
    if (this.shakeIntensity < 0.03) this.shakeIntensity = 0;
  }

  private updateTitlePreview(dt: number): void {
    // Silky idle bounce on the starter branch on the title screen
    const basePlat = this.platforms[0];
    if (!basePlat) return;

    this.player.prevX = this.player.x;
    this.player.prevY = this.player.y;
    const prevY = this.player.y;

    this.player.tailPhase += dt * 6;
    this.player.vy += 1200 * dt;
    this.player.y += this.player.vy * dt;
    this.player.pose = this.player.vy < 0 ? 'jump' : 'fall';

    if (this.player.vy > 0 && prevY <= basePlat.y + 8 && this.player.y >= basePlat.y) {
      this.player.y = basePlat.y;
      this.player.vy = -520;
      this.player.squash = 0.24;
      this.player.squashVel = -3.4;
      basePlat.bounceAnim = 1;
      basePlat.bounceOffset = 1.4;
      basePlat.bounceVel = 130;
    }

    stepPlayerSecondaryAnimation(this.player, dt);
    stepPlatformMotion(basePlat, dt, WORLD_WIDTH);
  }

  private handlePlatformLand(plat: Platform): void {
    this.player.y = plat.y;
    plat.bounceAnim = 1;

    // Check power-up hit
    if (plat.powerUp && !plat.powerUp.used) {
      const puX = plat.x + plat.powerUp.offsetX;
      if (Math.abs(this.player.x - puX) < 34) {
        plat.powerUp.used = true;
        plat.powerUp.anim = 1;
        plat.powerUp.prevAnim = 1;

        if (plat.powerUp.kind === 'spring') {
          this.player.vy = SPRING_VELOCITY;
          this.player.squash = 0.14;
          this.player.squashVel = -6.8;
          plat.bounceOffset = 2.0;
          plat.bounceVel = 205;
          this.addShake(4.2);
          this.bonusScore += SPRING_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 8, '#ff7b7b', 12, 'star');
          this.addFloatingText(puX, plat.y - 26, 'BOING!', '#ff8d7a');
          this.events.onSpring?.();
          return;
        }
        if (plat.powerUp.kind === 'ornament') {
          this.player.vy = ORNAMENT_VELOCITY;
          this.player.squash = 0.16;
          this.player.squashVel = -5.6;
          plat.bounceOffset = 1.8;
          plat.bounceVel = 175;
          this.addShake(2.8);
          this.bonusScore += ORNAMENT_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 10, '#f5c43d', 14, 'star');
          this.addFloatingText(puX, plat.y - 26, 'JINGLE!', '#9ff2b5');
          this.events.onOrnament?.();
          return;
        }
        if (plat.powerUp.kind === 'jetpack') {
          this.player.jetpackTimer = JETPACK_DURATION;
          this.player.invincibleTimer = JETPACK_DURATION + 1.1;
          this.player.vy = JETPACK_VELOCITY;
          this.player.squash = 0.12;
          this.player.squashVel = -5.4;
          plat.bounceOffset = 1.8;
          plat.bounceVel = 160;
          this.addShake(5.5);
          this.bonusScore += JETPACK_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 14, '#f5c43d', 18, 'star');
          this.addFloatingText(puX, plat.y - 30, 'STAR BOOST!', '#ffe484');
          this.events.onJetpack?.();
          return;
        }
      }
    }

    // Fragile ice branch shatters & tumbles apart!
    if (plat.kind === 'fragile') {
      plat.broken = true;
      plat.breakProgress = 0;
      plat.prevBreakProgress = 0;
      plat.bounceOffset = 2.0;
      plat.bounceVel = 120;
      this.player.vy = BOUNCE_VELOCITY * 0.88;
      this.player.squash = 0.18;
      this.player.squashVel = -3.2;
      this.addShake(1.8);
      this.spawnSplinters(plat.x + plat.width / 2, plat.y + 6);
      this.events.onTwigSnap?.();
      return;
    }

    // Disappearing frosted branch dissolves in a soft frost puff
    if (plat.kind === 'disappearing') {
      plat.broken = true;
      plat.breakProgress = 0;
      plat.prevBreakProgress = 0;
      plat.bounceOffset = 1.5;
      plat.bounceVel = 130;
      this.player.vy = BOUNCE_VELOCITY;
      this.player.squash = 0.22;
      this.player.squashVel = -3.6;
      this.spawnFrostPuff(plat.x + plat.width / 2, plat.y + 4, plat.width);
      this.events.onSnowPoof?.();
      return;
    }

    // Standard / moving bounce
    plat.bounceOffset = 1.5;
    plat.bounceVel = 140;
    this.player.vy = BOUNCE_VELOCITY;
    this.player.squash = 0.24;
    this.player.squashVel = -3.8;
    this.spawnBurst(this.player.x, plat.y + 2, '#9ce0a8', 6, 'dot');
    this.events.onBounce?.();
  }

  private triggerGameOver(report: DeathReport): void {
    this.mode = 'gameover';
    this.deathReport = report;
    this.events.onGameOver?.(Math.floor(this.score), this.hasBeatenBestThisRun, report);
  }

  private spawnSplinters(x: number, y: number): void {
    const colors = ['#c7ecff', '#e4f7ff', '#9bd4f5'];
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const px = x + side * (4 + Math.random() * 26);
      const rot = Math.random() * Math.PI * 2;
      this.particles.push({
        x: px,
        y,
        prevX: px,
        prevY: y,
        vx: side * (35 + Math.random() * 115) + (Math.random() - 0.5) * 30,
        vy: -75 + Math.random() * 110,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        alpha: 1,
        prevAlpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.28,
        rotation: rot,
        prevRotation: rot,
        vRot: side * (4 + Math.random() * 10),
        shape: 'splinter',
        gravity: 560,
        drag: 1.2,
        scaleFrom: 1,
        scaleTo: 0.65,
      });
    }
  }

  private spawnFrostPuff(x: number, y: number, width: number): void {
    for (let i = 0; i < 14; i++) {
      const spread = (i / 13 - 0.5) * width * 0.95;
      const px = x + spread + (Math.random() - 0.5) * 8;
      const py = y + (Math.random() - 0.5) * 8;
      const rot = Math.random() * Math.PI * 2;
      this.particles.push({
        x: px,
        y: py,
        prevX: px,
        prevY: py,
        vx: spread * 1.45 + (Math.random() - 0.5) * 40,
        vy: -38 - Math.random() * 44,
        size: 6 + Math.random() * 7,
        color: '#ffffff',
        alpha: 0.92,
        prevAlpha: 0.92,
        life: 0,
        maxLife: 0.48 + Math.random() * 0.26,
        rotation: rot,
        prevRotation: rot,
        vRot: (Math.random() - 0.5) * 3.5,
        shape: 'snow',
        gravity: 48,
        drag: 3.4,
        scaleFrom: 0.65,
        scaleTo: 1.55,
      });
    }
  }

  private spawnSparkle(x: number, y: number): void {
    const colors = ['#f5c43d', '#ff6b6b', '#fff5cc', '#63c778'];
    const rot = Math.random() * Math.PI * 2;
    this.particles.push({
      x,
      y,
      prevX: x,
      prevY: y,
      vx: (Math.random() - 0.5) * 90,
      vy: 110 + Math.random() * 110,
      size: 4 + Math.random() * 5.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      prevAlpha: 1,
      life: 0,
      maxLife: 0.42 + Math.random() * 0.28,
      rotation: rot,
      prevRotation: rot,
      vRot: (Math.random() - 0.5) * 9,
      shape: 'star',
      gravity: 110,
      drag: 2.2,
      scaleFrom: 1.05,
      scaleTo: 0.15,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    shape: Particle['shape']
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 55 + Math.random() * 135;
      const rot = Math.random() * Math.PI * 2;
      this.particles.push({
        x,
        y,
        prevX: x,
        prevY: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 45,
        size: 4 + Math.random() * 4.5,
        color,
        alpha: 1,
        prevAlpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.28,
        rotation: rot,
        prevRotation: rot,
        vRot: (Math.random() - 0.5) * 10,
        shape,
        gravity: shape === 'dot' ? 320 : 280,
        drag: 2.4,
        scaleFrom: 1.05,
        scaleTo: 0.25,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      originY: y,
      prevX: x,
      prevY: y,
      text,
      color,
      life: 0,
      prevLife: 0,
      maxLife: 0.92,
    });
  }

  private updateBoostTrail(dt: number): void {
    for (const pt of this.boostTrail) {
      pt.age += dt;
    }
    this.boostTrail = this.boostTrail.filter((pt) => pt.age < pt.maxAge);
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevRotation = p.rotation;
      p.prevAlpha = p.alpha;

      p.life += dt;
      const drag = p.drag ?? 0;
      if (drag > 0) {
        const dampFactor = Math.exp(-drag * dt);
        p.vx *= dampFactor;
        p.vy *= dampFactor;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity ?? 420) * dt;
      p.rotation += p.vRot * dt;

      const t = clamp(p.life / p.maxLife, 0, 1);
      p.alpha = Math.max(0, 1 - t * t);
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const ft of this.floatingTexts) {
      ft.prevX = ft.x;
      ft.prevY = ft.y;
      ft.prevLife = ft.life;
      ft.life += dt;
      const t = clamp(ft.life / ft.maxLife, 0, 1);
      const originY = ft.originY ?? ft.y;
      ft.y = originY - easeOutCubic(t) * 58;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life < ft.maxLife);
  }
}
