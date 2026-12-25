import { WORLD_WIDTH } from '../game/constants';
import type { GameEngine } from '../game/engine';
import {
  FIXED_DT,
  clamp,
  easeOutBack,
  easeOutCubic,
  lerp,
  lerpWrapped,
  smoothstep,
} from '../game/motion';
import type { BoostTrailPoint, FloatingText, Hazard, Particle, Platform } from '../game/types';
import { CREAM, GOLD, INK, platformVisualKind, type Artwork } from './art';
import { PineBackground } from './background';
import { drawCat } from './cats';

const PICKUP_WIDTHS = {
  spring: 34,
  ornament: 34,
  jetpack: 44,
} as const;

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private background: PineBackground;
  private scale = 1;
  private viewHeight = 700;

  constructor(private canvas: HTMLCanvasElement, private art: Artwork) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    this.ctx = ctx;
    this.background = new PineBackground(art);
  }

  resize(cssWidth: number, cssHeight: number): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;
    this.scale = this.canvas.width / WORLD_WIDTH;
    this.viewHeight = this.canvas.height / this.scale;
    return this.viewHeight;
  }

  clientXToWorldX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0) return WORLD_WIDTH / 2;
    const norm = (clientX - rect.left) / rect.width;
    return Math.max(0, Math.min(WORLD_WIDTH, norm * WORLD_WIDTH));
  }

  render(engine: GameEngine): void {
    const ctx = this.ctx;
    const alpha = engine.renderAlpha;
    const renderTime = lerp(engine.prevElapsed, engine.elapsed, alpha);
    const renderCameraY = lerp(engine.prevCameraY, engine.cameraY, alpha);
    const shakeX = lerp(engine.prevShakeX, engine.shakeX, alpha);
    const shakeY = lerp(engine.prevShakeY, engine.shakeY, alpha);

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    this.background.draw(ctx, renderCameraY, this.viewHeight, renderTime);

    // Subtle screen-space Star Boost speed lines
    const boostBlend = clamp(
      lerp(
        engine.player.prevBoostBlend ?? (engine.player.jetpackTimer > 0 ? 1 : 0),
        engine.player.boostBlend ?? (engine.player.jetpackTimer > 0 ? 1 : 0),
        alpha
      ),
      0,
      1
    );
    if (boostBlend > 0.02 && engine.mode === 'playing') {
      this.drawSpeedLines(ctx, renderTime, boostBlend);
    }

    ctx.save();
    ctx.translate(shakeX, -renderCameraY + shakeY);

    // Keep the moving preview below the title card free of random platforms.
    if (engine.mode === 'title') {
      if (this.viewHeight < 600) {
        ctx.restore();
        return;
      }
      const base = engine.platforms[0];
      const interpPlayerY = lerp(
        engine.player.prevY ?? engine.player.y,
        engine.player.y,
        alpha
      );
      const lift = Math.min(38, Math.max(0, (base.y - interpPlayerY) * 0.32));
      const zoom = Math.min(1, this.viewHeight / 710);
      ctx.translate(WORLD_WIDTH / 2, this.viewHeight - 76 * zoom);
      ctx.scale(zoom, zoom);
      ctx.translate(-WORLD_WIDTH / 2, -base.y);
      this.drawPlatform(ctx, base, alpha, renderTime);
      drawCat(
        ctx,
        {
          ...engine.player,
          y: base.y - lift,
          prevY: base.y - lift,
          vy: -220,
          fallBlend: 0,
          prevFallBlend: 0,
        },
        alpha,
        renderTime
      );
      ctx.restore();
      return;
    }

    for (const plat of engine.platforms) {
      const py = lerp(plat.prevY ?? plat.y, plat.y, alpha);
      const y = py - renderCameraY;
      if (y > -90 && y < this.viewHeight + 80) {
        this.drawPlatform(ctx, plat, alpha, renderTime);
      }
    }

    // Draw pickups above neighbouring ledges on tightly spaced rows.
    for (const plat of engine.platforms) {
      const item = plat.powerUp;
      if (!item || plat.broken) continue;
      if (!item.used || (item.kind === 'spring' && item.anim > 0.02)) {
        this.drawPickup(ctx, plat, alpha, renderTime);
      }
    }

    for (const hazard of engine.hazards) {
      this.drawHazard(ctx, hazard, alpha, renderTime);
    }

    // Silky Star Boost ribbon trail behind the cat
    if (engine.boostTrail.length >= 1) {
      this.drawBoostTrail(ctx, engine, alpha);
    }

    drawCat(ctx, engine.player, alpha, renderTime);

    for (const p of engine.particles) {
      this.drawParticle(ctx, p, alpha, renderTime);
    }

    for (const ft of engine.floatingTexts) {
      this.drawFloatingText(ctx, ft, alpha);
    }

    ctx.restore();
  }

  private drawSpeedLines(
    ctx: CanvasRenderingContext2D,
    time: number,
    intensity: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    const laneXs = [18, 36, 56, 78, 322, 344, 364, 382];
    const span = this.viewHeight + 160;
    for (let i = 0; i < laneXs.length; i++) {
      const speed = 780 + (i % 3) * 240;
      const len = 46 + (i % 4) * 22;
      const y = ((time * speed + i * 193) % span) - 80;
      const x = laneXs[i] + Math.sin(time * 3 + i) * 3;
      const a = intensity * (0.12 + (i % 3) * 0.055);
      const grad = ctx.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, 'rgba(255, 240, 178, 0)');
      grad.addColorStop(0.45, `rgba(255, 232, 150, ${a.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 248, 214, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6 + (i % 2) * 0.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBoostTrail(
    ctx: CanvasRenderingContext2D,
    engine: GameEngine,
    alpha: number
  ): void {
    const trail = engine.boostTrail;
    const catX = lerpWrapped(
      engine.player.prevX ?? engine.player.x,
      engine.player.x,
      alpha,
      WORLD_WIDTH
    );
    const catY = lerp(engine.player.prevY ?? engine.player.y, engine.player.y, alpha) - 16;

    const pts: BoostTrailPoint[] =
      engine.player.jetpackTimer > 0
        ? [...trail, { x: catX, y: catY, age: 0, maxAge: 0.34 }]
        : trail;
    if (pts.length < 2) return;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const shift of [0, -WORLD_WIDTH, WORLD_WIDTH]) {
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        if (Math.abs(p1.x - p0.x) > WORLD_WIDTH * 0.45) continue;

        const effectiveAge = Math.max(0, p1.age - (1 - alpha) * FIXED_DT);
        const life = clamp(1 - effectiveAge / p1.maxAge, 0, 1);
        const eased = life * life;
        if (eased <= 0.01) continue;

        const x0 = p0.x + shift;
        const x1 = p1.x + shift;
        if (Math.max(x0, x1) < -24 || Math.min(x0, x1) > WORLD_WIDTH + 24) {
          continue;
        }

        ctx.strokeStyle = `rgba(255, 198, 72, ${(eased * 0.34).toFixed(3)})`;
        ctx.lineWidth = 4 + eased * 18;
        ctx.beginPath();
        ctx.moveTo(x0, p0.y);
        ctx.lineTo(x1, p1.y);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 248, 206, ${(eased * 0.62).toFixed(3)})`;
        ctx.lineWidth = 1.5 + eased * 6.5;
        ctx.beginPath();
        ctx.moveTo(x0, p0.y);
        ctx.lineTo(x1, p1.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawPlatform(
    ctx: CanvasRenderingContext2D,
    plat: Platform,
    alpha: number,
    time: number
  ): void {
    const visualKind = platformVisualKind(plat.kind);
    const sprite = this.art.platforms[visualKind];
    const px = lerp(plat.prevX ?? plat.x, plat.x, alpha);
    const py = lerp(plat.prevY ?? plat.y, plat.y, alpha);
    const dip = lerp(plat.prevBounceOffset ?? 0, plat.bounceOffset ?? 0, alpha);
    const fadeAlpha = lerp(plat.prevFadeAlpha ?? plat.fadeAlpha, plat.fadeAlpha, alpha);
    const breakProg = lerp(
      plat.prevBreakProgress ?? 0,
      plat.breakProgress ?? 0,
      alpha
    );

    if (fadeAlpha <= 0.005) return;

    const dipNorm = clamp(dip / 9, -0.35, 1.1);
    const drawWidth = plat.width * (264 / 212) * (1 + dipNorm * 0.065);
    const frosted = visualKind === 'disappearing';
    const height = ((drawWidth * sprite.height) / sprite.width) * (1 - dipNorm * 0.16);
    const rimAnchor = frosted ? 0.285 : 0.345;
    const topOffset = -height * rimAnchor;
    const y = py + dip;
    const cx = px + plat.width / 2;
    const mirror = plat.seed % 2 < 1 ? -1 : 1;

    // Shattering & tumbling halves for broken fragile ice platforms
    if (plat.broken && plat.kind === 'fragile') {
      const drop = 56 * breakProg * breakProg;
      const spread = 15 * easeOutCubic(breakProg);
      const tumble = 0.72 * breakProg * (0.35 + 0.65 * breakProg);

      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.globalAlpha = fadeAlpha;
        ctx.translate(cx + side * spread, y + drop);
        ctx.rotate(-side * tumble);
        ctx.scale(mirror, 1);

        ctx.beginPath();
        const halfSign = side * mirror;
        if (halfSign < 0) {
          ctx.moveTo(-drawWidth * 0.6, topOffset - 8);
          ctx.lineTo(2, topOffset - 8);
          ctx.lineTo(-4, topOffset + height * 0.36);
          ctx.lineTo(3, topOffset + height * 0.68);
          ctx.lineTo(-2, topOffset + height + 8);
          ctx.lineTo(-drawWidth * 0.6, topOffset + height + 8);
        } else {
          ctx.moveTo(2, topOffset - 8);
          ctx.lineTo(drawWidth * 0.6, topOffset - 8);
          ctx.lineTo(drawWidth * 0.6, topOffset + height + 8);
          ctx.lineTo(-2, topOffset + height + 8);
          ctx.lineTo(3, topOffset + height * 0.68);
          ctx.lineTo(-4, topOffset + height * 0.36);
        }
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(sprite, -drawWidth / 2, topOffset, drawWidth, height);
        ctx.restore();
      }
      return;
    }

    // Soft frost-puff expansion & dissolve for disappearing platforms
    ctx.save();
    ctx.globalAlpha = fadeAlpha;
    if (plat.broken && frosted) {
      const puff = easeOutCubic(breakProg);
      const puffScale = 1 + puff * 0.14;
      ctx.translate(cx, y - puff * 6);
      ctx.scale(mirror * puffScale, puffScale);
    } else {
      ctx.translate(cx, y);
      if (mirror < 0) ctx.scale(-1, 1);
    }
    ctx.drawImage(sprite, -drawWidth / 2, topOffset, drawWidth, height);

    // Subtle twinkling tinsel glint on moving gold platforms
    if (visualKind === 'moving' && !plat.broken) {
      const twinkle = 0.4 + 0.6 * Math.sin(time * 5 + plat.seed);
      const gx = plat.width * 0.38;
      const gy = -height * 0.04;
      const gs = 11 + twinkle * 7;
      ctx.globalAlpha = fadeAlpha * (0.45 + 0.45 * twinkle);
      ctx.drawImage(this.art.particles.glint, gx - gs / 2, gy - gs / 2, gs, gs);
    }
    ctx.restore();
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    plat: Platform,
    alpha: number,
    time: number
  ): void {
    const item = plat.powerUp!;
    const sprite = this.art.pickups[item.kind];
    const w = PICKUP_WIDTHS[item.kind];
    const h = (w * sprite.height) / sprite.width;
    const px = lerp(plat.prevX ?? plat.x, plat.x, alpha);
    const py = lerp(plat.prevY ?? plat.y, plat.y, alpha);
    const dip = lerp(plat.prevBounceOffset ?? 0, plat.bounceOffset ?? 0, alpha);
    const itemX = px + item.offsetX;
    const baseY = py + dip + 3;

    // Elastic uncoil feedback right after a spring is triggered
    if (item.used && item.kind === 'spring') {
      const anim = lerp(item.prevAnim ?? item.anim, item.anim, alpha);
      if (anim <= 0.01) return;
      const progress = 1 - anim;
      const stretchY = 1 + easeOutBack(Math.min(1, progress * 1.5), 1.8) * 0.62;
      const squeezeX = 1 / Math.sqrt(stretchY);
      ctx.save();
      ctx.globalAlpha = clamp(anim * 1.25, 0, 1);
      ctx.translate(itemX, baseY);
      ctx.scale(squeezeX, stretchY);
      ctx.drawImage(sprite, -w / 2, -h, w, h);
      ctx.restore();
      return;
    }

    // Gentle idle bob, sway, breathing scale, and warm glint shimmer
    const isStar = item.kind === 'jetpack';
    const bobAmp = isStar ? 3.2 : item.kind === 'ornament' ? 2.2 : 1.1;
    const bob = Math.sin(time * 3.1 + plat.seed) * bobAmp - (isStar ? 2.5 : 0.8);
    const sway =
      item.kind === 'spring'
        ? 0
        : Math.sin(time * 2.2 + plat.seed * 1.3) * (isStar ? 0.1 : 0.055);
    const breathY =
      item.kind === 'spring'
        ? 1 + Math.sin(time * 3.8 + plat.seed) * 0.045
        : 1 + Math.sin(time * 2.8 + plat.seed) * 0.025;
    const breathX = 1 / Math.sqrt(breathY);

    const shimmer = (0.5 + 0.5 * Math.sin(time * 4.2 + plat.seed * 1.7)) ** 2;
    const glintSize = w * (isStar ? 1.15 : 0.85) * (0.75 + shimmer * 0.45);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (isStar ? 0.52 : 0.3) * (0.45 + shimmer * 0.55);
    ctx.drawImage(
      this.art.particles.glint,
      itemX - glintSize / 2,
      baseY + bob - h * 0.52 - glintSize / 2,
      glintSize,
      glintSize
    );
    ctx.restore();

    ctx.save();
    ctx.translate(itemX, baseY + bob);
    if (sway !== 0) {
      ctx.translate(0, -h * 0.5);
      ctx.rotate(sway);
      ctx.translate(0, h * 0.5);
    }
    ctx.scale(breathX, breathY);
    ctx.drawImage(sprite, -w / 2, -h, w, h);
    ctx.restore();
  }

  private drawHazard(
    ctx: CanvasRenderingContext2D,
    hazard: Hazard,
    alpha: number,
    time: number
  ): void {
    const hx = lerp(hazard.prevX ?? hazard.x, hazard.x, alpha);
    const hy = lerp(hazard.prevY ?? hazard.y, hazard.y, alpha);
    const rot = lerp(hazard.prevRotation ?? 0, hazard.rotation ?? 0, alpha);
    const fade = lerp(hazard.prevFadeAlpha ?? 1, hazard.fadeAlpha ?? 1, alpha);

    ctx.save();
    if (hazard.kind === 'swing-ornament' && !hazard.defeated) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hazard.baseX, hazard.baseY - 82);
      ctx.lineTo(hx, hy - hazard.radius * 1.1);
      ctx.stroke();
    }

    ctx.translate(hx, hy);
    ctx.rotate(rot);
    if (hazard.defeated) {
      const shrink = 0.68 + 0.32 * fade;
      ctx.scale(shrink, shrink);
      ctx.globalAlpha = clamp(fade * 0.85, 0, 1);
    }

    if (hazard.kind === 'gingerbread') {
      this.drawGingerbreadHazard(ctx, hazard.radius, time + hazard.seed);
    } else {
      this.drawSwingOrnamentHazard(ctx, hazard.radius);
    }
    ctx.restore();
  }

  /**
   * Hand-inked grumpy spiced gingerbread cookie hazard — charming & ultra-readable!
   */
  private drawGingerbreadHazard(ctx: CanvasRenderingContext2D, radius: number, t: number): void {
    const s = radius / 17;
    ctx.save();
    ctx.scale(s, s);

    // Subtle crimson warning aura so players immediately recognize it as a hazard
    const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 27);
    aura.addColorStop(0, 'rgba(255, 118, 84, 0.28)');
    aura.addColorStop(1, 'rgba(255, 118, 84, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fill();

    const armWave = Math.sin(t * 7) * 1.5;
    ctx.beginPath();
    ctx.arc(0, -11, 9.8, Math.PI * 0.82, Math.PI * 2.18, false);
    ctx.quadraticCurveTo(10, -4, 18.5, -5.5 + armWave);
    ctx.arc(18.5, -1.5 + armWave, 4.2, -Math.PI / 2, Math.PI / 2, false);
    ctx.quadraticCurveTo(11, 3, 9, 6);
    ctx.lineTo(12.5, 16);
    ctx.arc(8.5, 17.5, 4.4, -0.2, Math.PI * 0.9, false);
    ctx.quadraticCurveTo(0, 12.5, -4.5, 18.8);
    ctx.arc(-8.5, 17.5, 4.4, Math.PI * 0.1, Math.PI * 1.2, false);
    ctx.lineTo(-9, 6);
    ctx.quadraticCurveTo(-11, 3, -18.5, 2.5 - armWave);
    ctx.arc(-18.5, -1.5 - armWave, 4.2, Math.PI / 2, -Math.PI / 2, false);
    ctx.quadraticCurveTo(-10, -4, -8.2, -5.8);
    ctx.closePath();

    const cookieGrad = ctx.createLinearGradient(-14, -20, 14, 22);
    cookieGrad.addColorStop(0, '#d68944');
    cookieGrad.addColorStop(0.55, '#b8682d');
    cookieGrad.addColorStop(1, '#8c4819');
    ctx.fillStyle = cookieGrad;
    ctx.fill();

    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Crisp white royal-icing wavy cuffs on wrists & ankles
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14.5, -4.5 - armWave * 0.6);
    ctx.lineTo(-14.5, 1.5 - armWave * 0.6);
    ctx.moveTo(14.5, -4.5 + armWave * 0.6);
    ctx.lineTo(14.5, 1.5 + armWave * 0.6);
    ctx.moveTo(-11.2, 13.5);
    ctx.lineTo(-5.8, 15.2);
    ctx.moveTo(5.8, 15.2);
    ctx.lineTo(11.2, 13.5);
    ctx.stroke();

    // Ruby & emerald gumdrop buttons
    ctx.beginPath();
    ctx.arc(0, 1.2, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = '#e0353b';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 8.2, 2.7, 0, Math.PI * 2);
    ctx.fillStyle = '#2da35a';
    ctx.fill();
    ctx.stroke();

    // Grumpy eyes
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(-3.7, -11.2, 2.0, 0, Math.PI * 2);
    ctx.arc(3.7, -11.2, 2.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4.3, -11.8, 0.7, 0, Math.PI * 2);
    ctx.arc(3.1, -11.8, 0.7, 0, Math.PI * 2);
    ctx.fill();

    // Furrowed angry white-icing V-eyebrows
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-7.2, -15.2);
    ctx.lineTo(-1.4, -12.6);
    ctx.moveTo(7.2, -15.2);
    ctx.lineTo(1.4, -12.6);
    ctx.stroke();

    // Grumpy icing frown
    ctx.beginPath();
    ctx.arc(0, -4.8, 4.2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = CREAM;
    ctx.stroke();

    ctx.restore();
  }

  private drawSwingOrnamentHazard(ctx: CanvasRenderingContext2D, radius: number): void {
    ctx.beginPath();
    const spikes = 10;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? radius * 1.18 : radius * 0.86;
      const a = (i * Math.PI) / spikes;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#d93238';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(-5, -2, 3, 0, Math.PI * 2);
    ctx.arc(5, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(-2, -3);
    ctx.moveTo(9, -6);
    ctx.lineTo(2, -3);
    ctx.stroke();
  }

  private drawParticle(
    ctx: CanvasRenderingContext2D,
    p: Particle,
    alpha: number,
    time: number
  ): void {
    const px = lerp(p.prevX ?? p.x, p.x, alpha);
    const py = lerp(p.prevY ?? p.y, p.y, alpha);
    const rot = lerp(p.prevRotation ?? p.rotation, p.rotation, alpha);
    let pAlpha = lerp(p.prevAlpha ?? p.alpha, p.alpha, alpha);
    if (pAlpha <= 0.005) return;

    const t = clamp(p.life / p.maxLife, 0, 1);
    const scale = lerp(p.scaleFrom ?? 1, p.scaleTo ?? 1, t);
    if (p.shape === 'star') {
      pAlpha *= 0.78 + 0.22 * Math.sin(time * 24 + p.rotation * 3);
    }

    ctx.save();
    ctx.globalAlpha = clamp(pAlpha, 0, 1);
    ctx.translate(px, py);
    ctx.rotate(rot);
    const s = p.size * scale;

    if (p.shape === 'splinter') {
      ctx.drawImage(this.art.particles.splinter, -s * 1.35, -s * 1.35, s * 2.7, s * 2.7);
    } else if (p.shape === 'snow') {
      ctx.drawImage(this.art.particles.snow, -s * 1.25, -s * 1.25, s * 2.5, s * 2.5);
    } else if (p.shape === 'star') {
      ctx.drawImage(this.art.particles.star, -s * 1.25, -s * 1.25, s * 2.5, s * 2.5);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = p.color || GOLD;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFloatingText(
    ctx: CanvasRenderingContext2D,
    ft: FloatingText,
    alpha: number
  ): void {
    const fx = lerp(ft.prevX ?? ft.x, ft.x, alpha);
    const fy = lerp(ft.prevY ?? ft.y, ft.y, alpha);
    const flife = lerp(ft.prevLife ?? ft.life, ft.life, alpha);
    const t = clamp(flife / ft.maxLife, 0, 1);

    const popScale = t < 0.24 ? 0.35 + 0.65 * easeOutBack(t / 0.24, 2.15) : 1;
    const exitT = smoothstep(0.64, 1.0, t);
    const textScale = popScale * (1 + exitT * 0.08);
    const textAlpha = clamp(1 - exitT, 0, 1);
    if (textAlpha <= 0.005) return;

    ctx.save();
    ctx.globalAlpha = textAlpha;
    ctx.translate(fx, fy);
    ctx.scale(textScale, textScale);
    ctx.font = '800 19px "Chalkboard SE", "Marker Felt", ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = '#ffe994';
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}
