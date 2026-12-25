import {
  BOUNCE_VELOCITY,
  DEFAULT_VIEW_HEIGHT,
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
  checkHazardCollision,
  checkPlatformLanding,
  stepHazardMotion,
  stepPlatformMotion,
  stepPlayerPhysics,
} from './physics';
import type {
  CatId,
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
  originY = 0;
  score = 0;
  bonusScore = 0;
  bestScore = 0;
  hasBeatenBestThisRun = false;
  elapsed = 0;

  player: Player;
  platforms: Platform[] = [];
  hazards: Hazard[] = [];
  particles: Particle[] = [];
  floatingTexts: FloatingText[] = [];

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
    return {
      x: WORLD_WIDTH / 2,
      y: this.originY - 6,
      vx: 0,
      vy: BOUNCE_VELOCITY * 0.72,
      width: PLAYER_WIDTH,
      height: PLAYER_HEIGHT,
      facing: 1,
      catId,
      jetpackTimer: 0,
      invincibleTimer: 0,
      squash: 0,
      pose: 'jump',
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
    this.score = 0;
    this.bonusScore = 0;
    this.hasBeatenBestThisRun = false;
    this.particles = [];
    this.floatingTexts = [];
    this.hazards = [];
    this.genState = createGeneratorState(this.originY);
    this.platforms = createStarterPlatforms(this.genState, this.originY);
    this.player = this.createPlayer(catId);
    this.player.vy = BOUNCE_VELOCITY;
  }

  startGame(catId: CatId = this.player.catId): void {
    this.resetWorld(catId, 'playing');
    this.events.onBounce?.();
  }

  pause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
    }
  }

  resume(): void {
    if (this.mode === 'paused') {
      this.mode = 'playing';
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
    };
  }

  update(dt: number, input: InputState): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    this.elapsed += safeDt;

    if (this.mode === 'title') {
      this.updateTitlePreview(safeDt);
      return;
    }

    if (this.mode !== 'playing') {
      this.updateParticles(safeDt);
      return;
    }

    // Step player
    const prevY = stepPlayerPhysics(this.player, input, safeDt, WORLD_WIDTH);

    // Jetpack sparkle trail
    if (this.player.jetpackTimer > 0) {
      this.player.vy = JETPACK_VELOCITY;
      if (Math.random() < 0.85) {
        this.spawnSparkle(
          this.player.x + (Math.random() - 0.5) * 18,
          this.player.y - 4
        );
      }
    }

    // Step platforms & check landings
    for (const plat of this.platforms) {
      stepPlatformMotion(plat, safeDt, WORLD_WIDTH);

      if (checkPlatformLanding(this.player, prevY, plat, WORLD_WIDTH)) {
        this.handlePlatformLand(plat);
      }
    }

    // Step hazards & check collisions
    for (const hazard of this.hazards) {
      stepHazardMotion(hazard, safeDt, WORLD_WIDTH);
      const hit = checkHazardCollision(this.player, prevY, hazard, WORLD_WIDTH);
      if (hit === 'stomp') {
        hazard.defeated = true;
        hazard.defeatVy = 120;
        if (this.player.jetpackTimer <= 0) {
          this.player.vy = STOMP_VELOCITY;
          this.player.squash = -0.25;
        }
        this.bonusScore += STOMP_BONUS_SCORE;
        this.spawnBurst(hazard.x, hazard.y, '#f5c43d', 12, 'star');
        this.addFloatingText(hazard.x, hazard.y - 16, `+${STOMP_BONUS_SCORE}!`, '#c92a2a');
        this.events.onStomp?.();
      } else if (hit === 'hit') {
        this.triggerGameOver();
        return;
      }
    }

    // Smooth upward-only camera tracking
    const targetCameraY = this.player.y - this.viewHeight * 0.43;
    if (targetCameraY < this.cameraY) {
      this.cameraY += (targetCameraY - this.cameraY) * Math.min(1, safeDt * 12);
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
          this.addFloatingText(WORLD_WIDTH / 2, this.cameraY + 120, 'NEW BEST!', '#d43b3b');
          this.events.onHighScore?.();
        } else if (prevBest === 0) {
          this.hasBeatenBestThisRun = true;
        }
      }
    }

    // Generate new platforms above camera
    const { platforms: newPlats, hazards: newHazards } = generateUpTo(
      this.genState,
      this.cameraY - 320,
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
    this.hazards = this.hazards.filter((h) => h.y < cullY + 100);

    // Particles & floating text
    this.updateParticles(safeDt);

    // Check fall below screen
    if (this.player.y - this.player.height > this.cameraY + this.viewHeight + 24) {
      this.triggerGameOver();
    }
  }

  private updateTitlePreview(dt: number): void {
    // Cute idle bounce on the starter branch on the title screen
    this.player.tailPhase += dt * 6;
    const basePlat = this.platforms[0];
    if (!basePlat) return;
    const prevY = this.player.y;
    this.player.vy += 1200 * dt;
    this.player.y += this.player.vy * dt;
    this.player.pose = this.player.vy < 0 ? 'jump' : 'fall';
    this.player.squash *= Math.exp(-10 * dt);
    if (this.player.vy > 0 && prevY <= basePlat.y + 8 && this.player.y >= basePlat.y) {
      this.player.y = basePlat.y;
      this.player.vy = -520;
      this.player.squash = 0.24;
      basePlat.bounceAnim = 1;
    }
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

        if (plat.powerUp.kind === 'spring') {
          this.player.vy = SPRING_VELOCITY;
          this.player.squash = -0.32;
          this.bonusScore += SPRING_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 8, '#d93838', 10, 'star');
          this.addFloatingText(puX, plat.y - 24, 'BOING!', '#d93838');
          this.events.onSpring?.();
          return;
        }
        if (plat.powerUp.kind === 'ornament') {
          this.player.vy = ORNAMENT_VELOCITY;
          this.player.squash = -0.28;
          this.bonusScore += ORNAMENT_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 10, '#f5c43d', 12, 'star');
          this.addFloatingText(puX, plat.y - 24, 'JINGLE!', '#2b7a4b');
          this.events.onOrnament?.();
          return;
        }
        if (plat.powerUp.kind === 'jetpack') {
          this.player.jetpackTimer = JETPACK_DURATION;
          this.player.invincibleTimer = JETPACK_DURATION + 1.1;
          this.player.vy = JETPACK_VELOCITY;
          this.player.squash = -0.22;
          this.bonusScore += JETPACK_BONUS_SCORE;
          this.spawnBurst(puX, plat.y - 14, '#f5c43d', 16, 'star');
          this.addFloatingText(puX, plat.y - 28, 'STAR BOOST!', '#d98a1c');
          this.events.onJetpack?.();
          return;
        }
      }
    }

    // Fragile dry twig snaps!
    if (plat.kind === 'fragile') {
      plat.broken = true;
      this.player.vy = BOUNCE_VELOCITY * 0.88;
      this.player.squash = 0.2;
      this.spawnSplinters(plat.x + plat.width / 2, plat.y + 6);
      this.events.onTwigSnap?.();
      return;
    }

    // Disappearing snow-dusted branch vanishes after one bounce
    if (plat.kind === 'disappearing') {
      plat.broken = true;
      this.player.vy = BOUNCE_VELOCITY;
      this.player.squash = 0.24;
      this.spawnBurst(plat.x + plat.width / 2, plat.y + 4, '#ffffff', 10, 'snow');
      this.events.onSnowPoof?.();
      return;
    }

    // Standard / moving bounce
    this.player.vy = BOUNCE_VELOCITY;
    this.player.squash = 0.26;
    this.spawnBurst(this.player.x, plat.y + 2, '#5a9454', 5, 'dot');
    this.events.onBounce?.();
  }

  private triggerGameOver(): void {
    this.mode = 'gameover';
    this.events.onGameOver?.(Math.floor(this.score), this.hasBeatenBestThisRun);
  }

  private spawnSplinters(x: number, y: number): void {
    const colors = ['#7a5230', '#96683f', '#5c3c20'];
    for (let i = 0; i < 10; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 48,
        y,
        vx: (Math.random() - 0.5) * 190,
        vy: -60 + Math.random() * 140,
        size: 5 + Math.random() * 6,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 12,
        shape: 'splinter',
      });
    }
  }

  private spawnSparkle(x: number, y: number): void {
    const colors = ['#f5c43d', '#ff6b6b', '#fff5cc', '#63c778'];
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 70,
      vy: 120 + Math.random() * 120,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      life: 0,
      maxLife: 0.45 + Math.random() * 0.25,
      rotation: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 8,
      shape: 'star',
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
      const speed = 60 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 4 + Math.random() * 4,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 10,
        shape,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 0.85,
    });
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.rotation += p.vRot * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);

    for (const ft of this.floatingTexts) {
      ft.life += dt;
      ft.y -= 42 * dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life < ft.maxLife);
  }
}
