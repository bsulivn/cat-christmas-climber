import { WORLD_WIDTH } from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { Hazard, Particle, Platform } from '../game/types';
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
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    this.background.draw(ctx, engine.cameraY, this.viewHeight, engine.elapsed);
    ctx.translate(0, -engine.cameraY);

    // Keep the moving preview below the title card free of random platforms.
    if (engine.mode === 'title') {
      if (this.viewHeight < 600) return;
      const base = engine.platforms[0];
      const lift = Math.min(38, (base.y - engine.player.y) * 0.32);
      const zoom = Math.min(1, this.viewHeight / 710);
      ctx.translate(WORLD_WIDTH / 2, this.viewHeight - 76 * zoom);
      ctx.scale(zoom, zoom);
      ctx.translate(-WORLD_WIDTH / 2, -base.y);
      this.drawPlatform(ctx, base, engine.elapsed);
      drawCat(ctx, { ...engine.player, y: base.y - lift, vy: -220 }, engine.elapsed);
      return;
    }

    for (const plat of engine.platforms) {
      const y = plat.y - engine.cameraY;
      if (y > -80 && y < this.viewHeight + 60) {
        this.drawPlatform(ctx, plat, engine.elapsed);
      }
    }

    // Draw pickups above neighbouring ledges on tightly spaced rows.
    for (const plat of engine.platforms) {
      if (plat.powerUp && !plat.powerUp.used && !plat.broken) {
        this.drawPickup(ctx, plat, engine.elapsed);
      }
    }

    for (const hazard of engine.hazards) {
      this.drawHazard(ctx, hazard, engine.elapsed);
    }

    drawCat(ctx, engine.player, engine.elapsed);

    for (const p of engine.particles) {
      this.drawParticle(ctx, p);
    }

    for (const ft of engine.floatingTexts) {
      this.drawFloatingText(ctx, ft);
    }
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform, time: number): void {
    const visualKind = platformVisualKind(plat.kind);
    const sprite = this.art.platforms[visualKind];
    const bounce = Math.sin(plat.bounceAnim * Math.PI);
    // Sprite canvas includes 28px side margin around the 208px rim for the ornament cap.
    const drawWidth = plat.width * (264 / 212) * (1 + bounce * 0.05);
    const frosted = visualKind === 'disappearing';
    const height = (drawWidth * sprite.height) / sprite.width * (1 - bounce * 0.18);
    const y = plat.y + bounce * 3.5;
    const cx = plat.x + plat.width / 2;

    ctx.save();
    ctx.globalAlpha = plat.fadeAlpha;
    ctx.translate(cx, y);
    if (plat.seed % 2 < 1) ctx.scale(-1, 1);
    // Align the ornament's top landing oval cleanly with the collision surface y
    const rimAnchor = frosted ? 0.285 : 0.345;
    ctx.drawImage(sprite, -drawWidth / 2, -height * rimAnchor, drawWidth, height);

    // Subtle twinkling tinsel glint on moving gold platforms
    if (visualKind === 'moving' && !plat.broken) {
      const twinkle = 0.4 + 0.6 * Math.sin(time * 5 + plat.seed);
      const gx = plat.width * 0.38;
      const gy = -height * 0.04;
      const gs = 11 + twinkle * 7;
      ctx.globalAlpha = plat.fadeAlpha * (0.45 + 0.45 * twinkle);
      ctx.drawImage(this.art.particles.glint, gx - gs / 2, gy - gs / 2, gs, gs);
    }
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, plat: Platform, time: number): void {
    const item = plat.powerUp!;
    const sprite = this.art.pickups[item.kind];
    const w = PICKUP_WIDTHS[item.kind];
    const h = (w * sprite.height) / sprite.width;
    const bounceY = plat.y + Math.sin(plat.bounceAnim * Math.PI) * 3.5;
    const hover = item.kind === 'jetpack' ? Math.sin(time * 4.5 + plat.id) * 3.5 : 0;
    const px = plat.x + item.offsetX;
    const py = bounceY + hover;

    ctx.save();
    if (item.kind === 'jetpack' || item.kind === 'ornament') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 5 + plat.id);
      const gs = w * (1.1 + pulse * 0.25);
      ctx.globalAlpha = 0.35 + pulse * 0.25;
      ctx.drawImage(this.art.particles.glint, px - gs / 2, py - h * 0.55 - gs / 2, gs, gs);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(sprite, px - w / 2, py - h + 3, w, h);
    ctx.restore();
  }

  private drawHazard(ctx: CanvasRenderingContext2D, hazard: Hazard, time: number): void {
    ctx.save();
    if (hazard.kind === 'swing-ornament' && !hazard.defeated) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hazard.baseX, hazard.baseY - 82);
      ctx.lineTo(hazard.x, hazard.y - hazard.radius * 1.1);
      ctx.stroke();
    }

    ctx.translate(hazard.x, hazard.y);
    if (hazard.defeated) {
      ctx.rotate(time * 9);
      ctx.globalAlpha = 0.72;
    } else if (hazard.kind === 'gingerbread') {
      // Feisty marching wobble!
      ctx.rotate(Math.sin(time * 6.5 + hazard.seed) * 0.12);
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

    // Unified chunky gingerbread cookie silhouette
    const armWave = Math.sin(t * 7) * 1.5;
    ctx.beginPath();
    // Top of head
    ctx.arc(0, -11, 9.8, Math.PI * 0.82, Math.PI * 2.18, false);
    // Right arm
    ctx.quadraticCurveTo(10, -4, 18.5, -5.5 + armWave);
    ctx.arc(18.5, -1.5 + armWave, 4.2, -Math.PI / 2, Math.PI / 2, false);
    ctx.quadraticCurveTo(11, 3, 9, 6);
    // Right leg
    ctx.lineTo(12.5, 16);
    ctx.arc(8.5, 17.5, 4.4, -0.2, Math.PI * 0.9, false);
    // Crotch arch
    ctx.quadraticCurveTo(0, 12.5, -4.5, 18.8);
    // Left leg
    ctx.arc(-8.5, 17.5, 4.4, Math.PI * 0.1, Math.PI * 1.2, false);
    ctx.lineTo(-9, 6);
    // Left arm
    ctx.quadraticCurveTo(-11, 3, -18.5, 2.5 - armWave);
    ctx.arc(-18.5, -1.5 - armWave, 4.2, Math.PI / 2, -Math.PI / 2, false);
    ctx.quadraticCurveTo(-10, -4, -8.2, -5.8);
    ctx.closePath();

    // Warm toasted gingerbread fill
    const cookieGrad = ctx.createLinearGradient(-14, -20, 14, 22);
    cookieGrad.addColorStop(0, '#d68944');
    cookieGrad.addColorStop(0.55, '#b8682d');
    cookieGrad.addColorStop(1, '#8c4819');
    ctx.fillStyle = cookieGrad;
    ctx.fill();

    // Crisp outer dark-ink cookie outline
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Crisp white royal-icing wavy cuffs on wrists & ankles
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    // Left & right wrist icing
    ctx.moveTo(-14.5, -4.5 - armWave * 0.6);
    ctx.lineTo(-14.5, 1.5 - armWave * 0.6);
    ctx.moveTo(14.5, -4.5 + armWave * 0.6);
    ctx.lineTo(14.5, 1.5 + armWave * 0.6);
    // Ankle icing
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

    // Eye glints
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
    // Spiky mischievous crimson ornament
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

    // Angry eyes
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

  private drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    const s = p.size;

    if (p.shape === 'splinter') {
      ctx.drawImage(this.art.particles.splinter, -s * 1.35, -s * 1.35, s * 2.7, s * 2.7);
    } else if (p.shape === 'snow') {
      ctx.drawImage(this.art.particles.snow, -s * 1.25, -s * 1.25, s * 2.5, s * 2.5);
    } else if (p.shape === 'star') {
      ctx.drawImage(this.art.particles.star, -s * 1.25, -s * 1.25, s * 2.5, s * 2.5);
    } else {
      // Crisp hand-inked sparkle dot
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
    ft: { x: number; y: number; text: string; color: string; life: number; maxLife: number }
  ): void {
    const t = ft.life / ft.maxLife;
    const pop = t < 0.18 ? 0.75 + (t / 0.18) * 0.35 : 1.1 - (t - 0.18) * 0.15;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.translate(ft.x, ft.y);
    ctx.scale(pop, pop);
    ctx.font = '800 18px "Chalkboard SE", "Marker Felt", ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = '#ffe994';
    ctx.fillText(ft.text, 0, 0);
    ctx.restore();
  }
}
