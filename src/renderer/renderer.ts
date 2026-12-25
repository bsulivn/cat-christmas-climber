import type { Theme } from '../storage';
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
import type { BoostTrailPoint, DeathReport, FloatingText, Hazard, Particle, Platform } from '../game/types';
import type { Artwork } from './art';
import { PineBackground } from './background';
import { drawCat } from './cats';

const pickups = {
  spring: ['power-spring', 33],
  ornament: ['power-ornament', 35],
  jetpack: ['power-star', 46],
} as const;

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private background: PineBackground;
  private theme: Theme;
  private scale = 1;
  private viewHeight = 700;

  constructor(private canvas: HTMLCanvasElement, private art: Artwork, theme: Theme) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    this.ctx = ctx;
    this.theme = theme;
    this.background = new PineBackground(art, theme);
  }

  setTheme(theme: Theme): void {
    this.theme = theme;
    this.background = new PineBackground(this.art, theme);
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

  captureImpactSnapshot(engine: GameEngine, report: DeathReport): string | null {
    if (report.cause === 'fall') return null;
    try {
      // Render the exact impact frame before cropping
      this.render(engine);
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      if (cw <= 0 || ch <= 0) return null;

      const cropPx = Math.min(cw, ch, Math.max(64, Math.round(124 * this.scale)));
      const cx = (report.impactX ?? engine.player.x) * this.scale;
      const cy = ((report.impactY ?? engine.player.y) - engine.cameraY) * this.scale;
      const sx = clamp(Math.round(cx - cropPx / 2), 0, Math.max(0, cw - cropPx));
      const sy = clamp(Math.round(cy - cropPx / 2), 0, Math.max(0, ch - cropPx));

      const out = document.createElement('canvas');
      out.width = 128;
      out.height = 128;
      const octx = out.getContext('2d');
      if (!octx) return null;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(this.canvas, sx, sy, cropPx, cropPx, 0, 0, 128, 128);
      return out.toDataURL('image/png');
    } catch {
      return null;
    }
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
      this.drawPlatform(ctx, base, alpha);
      drawCat(
        ctx,
        {
          ...engine.player,
          y: base.y - lift,
          prevY: base.y - lift,
          vy: -1,
          fallBlend: 0,
          prevFallBlend: 0,
        },
        this.art.coats,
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
        this.drawPlatform(ctx, plat, alpha);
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

    drawCat(ctx, engine.player, this.art.coats, alpha, renderTime);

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
      const alpha = intensity * (0.12 + (i % 3) * 0.055);
      const grad = ctx.createLinearGradient(x, y, x, y + len);
      grad.addColorStop(0, 'rgba(255, 240, 178, 0)');
      grad.addColorStop(0.45, `rgba(255, 232, 150, ${alpha.toFixed(3)})`);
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

    // Build chronological points from oldest to newest, appending the live cat head while boosting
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
        // Break ribbon cleanly across horizontal wrap seam
        if (Math.abs(p1.x - p0.x) > WORLD_WIDTH * 0.45) continue;

        const effectiveAge = Math.max(0, p1.age - (1 - alpha) * FIXED_DT);
        const life = clamp(1 - effectiveAge / p1.maxAge, 0, 1);
        const eased = life * life;
        if (eased <= 0.01) continue;

        const x0 = p0.x + shift;
        const x1 = p1.x + shift;
        if (
          Math.max(x0, x1) < -24 ||
          Math.min(x0, x1) > WORLD_WIDTH + 24
        ) {
          continue;
        }

        // Warm outer golden ribbon glow
        ctx.strokeStyle = `rgba(255, 198, 72, ${(eased * 0.34).toFixed(3)})`;
        ctx.lineWidth = 4 + eased * 18;
        ctx.beginPath();
        ctx.moveTo(x0, p0.y);
        ctx.lineTo(x1, p1.y);
        ctx.stroke();

        // Bright starlight inner ribbon core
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

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform, alpha: number) {
    const { kind } = plat;
    const sprite =
      this.art.platforms[kind === 'moving-h' || kind === 'moving-v' ? 'moving' : kind];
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
    const width = plat.width * (1 + dipNorm * 0.065);
    // The cap sits above the oval. Keep the centre of the rim on the
    // collision plane while deepening the bowl to match the illustration.
    const frosted = kind === 'disappearing';
    const height = width * (frosted ? 0.63 : 0.72) * (1 - dipNorm * 0.16);
    const topOffset = -height * (frosted ? 0.18 : 0.31);
    const y = py + dip;
    const cx = px + plat.width / 2;
    const mirror = plat.seed % 2 < 1 ? -1 : 1;

    // Shattering & tumbling halves for broken fragile ice platforms
    if (plat.broken && kind === 'fragile') {
      const drop = 56 * breakProg * breakProg;
      const spread = 15 * easeOutCubic(breakProg);
      const tumble = 0.72 * breakProg * (0.35 + 0.65 * breakProg);

      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.globalAlpha = fadeAlpha;
        ctx.translate(cx + side * spread, y + drop);
        ctx.rotate(-side * tumble);
        ctx.scale(mirror, 1);

        // Clip cleanly along a jagged ice crack down the middle
        ctx.beginPath();
        const halfSign = side * mirror;
        if (halfSign < 0) {
          ctx.moveTo(-width * 0.6, topOffset - 8);
          ctx.lineTo(2, topOffset - 8);
          ctx.lineTo(-4, topOffset + height * 0.36);
          ctx.lineTo(3, topOffset + height * 0.68);
          ctx.lineTo(-2, topOffset + height + 8);
          ctx.lineTo(-width * 0.6, topOffset + height + 8);
        } else {
          ctx.moveTo(2, topOffset - 8);
          ctx.lineTo(width * 0.6, topOffset - 8);
          ctx.lineTo(width * 0.6, topOffset + height + 8);
          ctx.lineTo(-2, topOffset + height + 8);
          ctx.lineTo(3, topOffset + height * 0.68);
          ctx.lineTo(-4, topOffset + height * 0.36);
        }
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(sprite, -width / 2, topOffset, width, height);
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
    ctx.drawImage(sprite, -width / 2, topOffset, width, height);
    ctx.restore();
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    plat: Platform,
    alpha: number,
    time: number
  ) {
    const item = plat.powerUp!;
    const [name, w] = pickups[item.kind];
    const image = this.art.sprites[name];
    const h = (w * image.height) / image.width;
    const px = lerp(plat.prevX ?? plat.x, plat.x, alpha);
    const py = lerp(plat.prevY ?? plat.y, plat.y, alpha);
    const dip = lerp(plat.prevBounceOffset ?? 0, plat.bounceOffset ?? 0, alpha);
    const itemX = px + item.offsetX;
    const baseY = py + dip + 1;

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
      ctx.drawImage(image, -w / 2, -h, w, h);
      ctx.restore();
      return;
    }

    // Gentle idle bob, sway, and warm glint shimmer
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

    // Subtle twinkling shimmer behind pickup
    const shimmer = (0.5 + 0.5 * Math.sin(time * 4.2 + plat.seed * 1.7)) ** 2;
    const glintSize = w * (isStar ? 1.15 : 0.85) * (0.75 + shimmer * 0.45);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (isStar ? 0.52 : 0.3) * (0.45 + shimmer * 0.55);
    ctx.drawImage(
      this.art.sprites.glint,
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
    ctx.drawImage(image, -w / 2, -h, w, h);
    ctx.restore();
  }

  private drawHazard(
    ctx: CanvasRenderingContext2D,
    hazard: Hazard,
    alpha: number,
    time: number
  ) {
    const cookie = hazard.kind === 'gingerbread';
    const image =
      this.art.sprites[cookie ? 'hazard-gingerbread' : 'hazard-ornament'];
    const w = hazard.radius * (cookie ? 2.2 : 2.65);
    const h = (w * image.height) / image.width;
    const hx = lerp(hazard.prevX ?? hazard.x, hazard.x, alpha);
    const hy = lerp(hazard.prevY ?? hazard.y, hazard.y, alpha);
    const rot = lerp(hazard.prevRotation ?? 0, hazard.rotation ?? 0, alpha);
    const fade = lerp(hazard.prevFadeAlpha ?? 1, hazard.fadeAlpha ?? 1, alpha);
    const pulse = 0.5 + 0.5 * Math.sin(time * 5.2 + hazard.seed * 1.7);
    const snowy = this.theme === 'snowy';

    ctx.save();
    if (!cookie && !hazard.defeated) {
      ctx.strokeStyle = snowy ? '#c93838' : '#f28b7d';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hazard.baseX, hazard.baseY - 80);
      ctx.lineTo(hx, hy - h * 0.52);
      ctx.stroke();
    }

    // Soft pulsing crimson danger aura behind active hazards (readable on both Midnight & Snowy)
    if (!hazard.defeated) {
      const auraR = hazard.radius * (1.8 + pulse * 0.26);
      const auraGrad = ctx.createRadialGradient(hx, hy, hazard.radius * 0.25, hx, hy, auraR);
      if (snowy) {
        auraGrad.addColorStop(0, `rgba(220, 28, 42, ${(0.44 + pulse * 0.14).toFixed(3)})`);
        auraGrad.addColorStop(0.55, `rgba(214, 34, 48, ${(0.22 + pulse * 0.1).toFixed(3)})`);
        auraGrad.addColorStop(1, 'rgba(214, 34, 48, 0)');
      } else {
        auraGrad.addColorStop(0, `rgba(255, 48, 56, ${(0.46 + pulse * 0.16).toFixed(3)})`);
        auraGrad.addColorStop(0.55, `rgba(235, 32, 46, ${(0.2 + pulse * 0.1).toFixed(3)})`);
        auraGrad.addColorStop(1, 'rgba(235, 32, 46, 0)');
      }
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle pulsing crimson warning halo ring
      const ringR = hazard.radius * (cookie ? 1.2 : 1.18) + pulse * 2.2;
      ctx.save();
      ctx.strokeStyle = snowy
        ? `rgba(205, 28, 40, ${(0.42 + pulse * 0.26).toFixed(3)})`
        : `rgba(255, 86, 86, ${(0.4 + pulse * 0.28).toFixed(3)})`;
      ctx.lineWidth = 1.75;
      ctx.setLineDash(cookie ? [] : [5, 4]);
      ctx.lineDashOffset = -time * 16;
      ctx.beginPath();
      ctx.arc(hx, hy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(hx, hy);
    ctx.rotate(rot);
    if (hazard.defeated) {
      const shrink = 0.68 + 0.32 * fade;
      ctx.scale(shrink, shrink);
      ctx.globalAlpha = clamp(fade * 0.85, 0, 1);
    }
    ctx.drawImage(image, -w / 2, -h * (cookie ? 0.5 : 0.55), w, h);

    // Extra crisp angry facial cues so hazards read unmistakably as threats at small phone scale
    if (!hazard.defeated) {
      if (cookie) {
        // Fiery red-orange eye glints
        const eyeY = -h * 0.255;
        const eyeDX = w * 0.102;
        const eyeR = Math.max(2.1, w * 0.048);
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#ff3b2f';
          ctx.beginPath();
          ctx.arc(side * eyeDX, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffe082';
          ctx.beginPath();
          ctx.arc(side * eyeDX - eyeR * 0.2, eyeY - eyeR * 0.2, eyeR * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bold furrowed angry eyebrows
        ctx.strokeStyle = '#5c1212';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(2.2, w * 0.052);
        ctx.beginPath();
        ctx.moveTo(-w * 0.175, -h * 0.33);
        ctx.lineTo(-w * 0.035, -h * 0.285);
        ctx.moveTo(w * 0.175, -h * 0.33);
        ctx.lineTo(w * 0.035, -h * 0.285);
        ctx.stroke();

        // Pulsing crayon anger mark near upper-right temple
        const popScale = 0.88 + pulse * 0.22;
        const popX = w * 0.29;
        const popY = -h * 0.36;
        const r = Math.max(3.6, w * 0.088) * popScale;
        ctx.save();
        ctx.translate(popX, popY);
        ctx.strokeStyle = snowy ? '#c81d25' : '#ff4747';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(r * 0.22, r * 0.72);
          ctx.quadraticCurveTo(r * 0.28, r * 0.28, r * 0.72, r * 0.22);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        // Subtle fiery crimson eye glints on the spiky hazard ornament
        const eyeY = -h * 0.03;
        const eyeR = Math.max(2, w * 0.042);
        for (const ox of [-w * 0.145, w * 0.145]) {
          ctx.fillStyle = `rgba(255, 58, 48, ${(0.78 + pulse * 0.22).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ox, eyeY, eyeR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff0a8';
          ctx.beginPath();
          ctx.arc(ox - eyeR * 0.22, eyeY - eyeR * 0.22, eyeR * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  private drawParticle(
    ctx: CanvasRenderingContext2D,
    p: Particle,
    alpha: number,
    time: number
  ) {
    const { sprites } = this.art;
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
      // Triangular shards of the cracked ice painting.
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.5);
      ctx.lineTo(s, 0);
      ctx.lineTo(-s * 0.45, s * 0.65);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(sprites['plat-ice'], 120, 78, 295, 153, -s, -s, 2 * s, 2 * s);
    } else {
      const image =
        p.shape === 'snow'
          ? sprites.snow
          : p.shape === 'star'
            ? sprites['hud-star']
            : sprites.glint;
      ctx.drawImage(image, -s, -s, s * 2, s * 2);
    }
    ctx.restore();
  }

  private drawFloatingText(
    ctx: CanvasRenderingContext2D,
    ft: FloatingText,
    alpha: number
  ) {
    const fx = lerp(ft.prevX ?? ft.x, ft.x, alpha);
    const fy = lerp(ft.prevY ?? ft.y, ft.y, alpha);
    const flife = lerp(ft.prevLife ?? ft.life, ft.life, alpha);
    const t = clamp(flife / ft.maxLife, 0, 1);

    // Elastic pop-in followed by gentle expansion & smooth float-out
    const popScale = t < 0.24 ? 0.35 + 0.65 * easeOutBack(t / 0.24, 2.15) : 1;
    const exitT = smoothstep(0.64, 1.0, t);
    const textScale = popScale * (1 + exitT * 0.08);
    const textAlpha = clamp(1 - exitT, 0, 1);
    if (textAlpha <= 0.005) return;

    ctx.save();
    ctx.globalAlpha = textAlpha;
    ctx.translate(fx, fy);
    ctx.scale(textScale, textScale);
    ctx.font = '24px "Frosty Christmas", "Chalkboard SE", "Comic Sans MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0d192e';
    ctx.lineWidth = 4.5;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color || '#fae18c';
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}
