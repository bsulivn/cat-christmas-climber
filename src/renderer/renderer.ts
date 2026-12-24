import { WORLD_WIDTH } from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { Hazard, Particle, Platform } from '../game/types';
import type { Artwork } from './art';
import { PineBackground } from './background';
import { drawCat } from './cats';

const pickups = {
  spring: ['power-spring', 33], ornament: ['power-ornament', 35], jetpack: ['power-star', 46],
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
      this.drawPlatform(ctx, base);
      drawCat(ctx, { ...engine.player, y: base.y - lift, vy: -1 }, this.art.coats);
      return;
    }
    for (const plat of engine.platforms) {
      const y = plat.y - engine.cameraY;
      if (y > -80 && y < this.viewHeight + 60) this.drawPlatform(ctx, plat);
    }
    // Draw pickups above neighbouring ledges on tightly spaced rows.
    for (const plat of engine.platforms) {
      if (plat.powerUp && !plat.powerUp.used && !plat.broken) this.drawPickup(ctx, plat);
    }
    for (const hazard of engine.hazards) this.drawHazard(ctx, hazard, engine.elapsed);
    drawCat(ctx, engine.player, this.art.coats);
    for (const p of engine.particles) this.drawParticle(ctx, p);
    for (const ft of engine.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.font = 'bold 18px "Chalkboard SE", "Comic Sans MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0d192e';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = '#fae18c';
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform) {
    const { kind } = plat;
    const sprite = this.art.platforms[kind === 'moving-h' || kind === 'moving-v' ? 'moving' : kind];
    const bounce = Math.sin(plat.bounceAnim * Math.PI);
    const width = plat.width * (1 + bounce * 0.045);
    // The cap sits above the oval. Keep the centre of the rim on the
    // collision plane while deepening the bowl to match the illustration.
    const frosted = plat.kind === 'disappearing';
    const height = width * (frosted ? 0.63 : 0.72) * (1 - bounce * 0.19);
    const y = plat.y + bounce * 3;
    const cx = plat.x + plat.width / 2;
    ctx.save();
    ctx.globalAlpha = plat.fadeAlpha;
    ctx.translate(cx, y);
    if (plat.seed % 2 < 1) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -width / 2, -height * (frosted ? 0.18 : 0.31), width, height);
    ctx.restore();
  }

  private drawPickup(ctx: CanvasRenderingContext2D, plat: Platform) {
    const item = plat.powerUp!;
    const [name, w] = pickups[item.kind];
    const image = this.art.sprites[name];
    const h = w * image.height / image.width;
    const y = plat.y + Math.sin(plat.bounceAnim * Math.PI) * 3;
    ctx.drawImage(image, plat.x + item.offsetX - w / 2, y - h + 1, w, h);
  }

  private drawHazard(ctx: CanvasRenderingContext2D, hazard: Hazard, time: number) {
    const cookie = hazard.kind === 'gingerbread';
    const image = this.art.sprites[cookie ? 'hazard-gingerbread' : 'hazard-ornament'];
    const w = hazard.radius * (cookie ? 2.2 : 2.65);
    const h = w * image.height / image.width;
    ctx.save();
    if (!cookie && !hazard.defeated) {
      ctx.strokeStyle = '#f6d682';
      ctx.beginPath();
      ctx.moveTo(hazard.baseX, hazard.baseY - 80);
      ctx.lineTo(hazard.x, hazard.y - h * 0.52);
      ctx.stroke();
    }
    ctx.translate(hazard.x, hazard.y);
    if (hazard.defeated) {
      ctx.rotate(time * 8);
      ctx.globalAlpha = 0.7;
    }
    ctx.drawImage(image, -w / 2, -h * (cookie ? 0.5 : 0.55), w, h);
    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, p: Particle) {
    const { sprites } = this.art;
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    const s = p.size;
    if (p.shape === 'splinter') {
      // Triangular shards of the cracked ice painting.
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.5);
      ctx.lineTo(s, 0);
      ctx.lineTo(-s * 0.45, s * 0.65);
      ctx.clip();
      ctx.drawImage(sprites['plat-ice'], 120, 78, 295, 153, -s, -s, 2 * s, 2 * s);
    } else {
      const image = p.shape === 'snow' ? sprites.snow
        : p.shape === 'star' ? sprites['hud-star'] : sprites.glint;
      ctx.drawImage(image, -s, -s, s * 2, s * 2);
    }
    ctx.restore();
  }
}
