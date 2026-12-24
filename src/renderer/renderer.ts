import { WORLD_WIDTH } from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { Hazard, Particle, Platform, PowerUp } from '../game/types';
import { renderBackground } from './background';
import { drawCat } from './cats';
import { crayonLine, crayonPill, crayonStar } from './crayon';

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private viewHeight = 700;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
  }

  /**
   * Resizes the canvas to fit the viewport at crisp HiDPI while keeping
   * logical world width fixed at WORLD_WIDTH (400).
   */
  resize(cssWidth: number, cssHeight: number): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    this.scale = (cssWidth / WORLD_WIDTH) * dpr;
    this.viewHeight = cssHeight / (cssWidth / WORLD_WIDTH);
    return this.viewHeight;
  }

  /**
   * Converts a client/viewport X coordinate to logical world X in [0, WORLD_WIDTH].
   */
  clientXToWorldX(clientX: number): number {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0) return WORLD_WIDTH / 2;
    const norm = (clientX - rect.left) / rect.width;
    return Math.max(0, Math.min(WORLD_WIDTH, norm * WORLD_WIDTH));
  }

  render(engine: GameEngine): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    // 1. Background (notebook paper + evolving Christmas tree + snow)
    renderBackground(ctx, engine.cameraY, this.viewHeight, engine.score, engine.elapsed);

    // 2. World-space entities
    ctx.save();
    ctx.translate(0, -engine.cameraY);

    for (const plat of engine.platforms) {
      this.drawPlatform(ctx, plat);
    }

    for (const hazard of engine.hazards) {
      this.drawHazard(ctx, hazard, engine.elapsed);
    }

    // Draw player (and wrapped twin when straddling left/right screen edges)
    drawCat(ctx, engine.player.x, engine.player.y, engine.player);
    if (engine.player.x < 34) {
      drawCat(ctx, engine.player.x + WORLD_WIDTH, engine.player.y, engine.player);
    } else if (engine.player.x > WORLD_WIDTH - 34) {
      drawCat(ctx, engine.player.x - WORLD_WIDTH, engine.player.y, engine.player);
    }

    // Particles
    for (const p of engine.particles) {
      this.drawParticle(ctx, p);
    }

    // Floating callout text
    for (const ft of engine.floatingTexts) {
      const alpha = Math.max(0, 1 - ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 18px "Comic Sans MS", "Chalkboard SE", cursive, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#fbf6e9';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, plat: Platform): void {
    ctx.save();
    ctx.globalAlpha = plat.fadeAlpha;
    const bounceOffset = Math.sin(plat.bounceAnim * Math.PI) * 4;
    const y = plat.y + bounceOffset;

    if (plat.kind === 'standard') {
      // Sturdy green pine branch
      crayonPill(ctx, plat.x, y, plat.width, plat.height, '#4e9650', '#255228', plat.seed);
      // Little pine needle tufts
      crayonLine(ctx, plat.x + 10, y + 2, plat.x + 16, y - 3, '#2f6e33', 1.8, plat.seed + 1);
      crayonLine(ctx, plat.x + plat.width - 14, y + 2, plat.x + plat.width - 8, y - 3, '#2f6e33', 1.8, plat.seed + 2);
    } else if (plat.kind === 'moving-h' || plat.kind === 'moving-v') {
      // Festive tinsel / garland branch
      crayonPill(ctx, plat.x, y, plat.width, plat.height, '#3d8cb8', '#1d4d6b', plat.seed);
      // Gold tinsel zig-zag
      ctx.strokeStyle = '#f5c43d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = plat.x + 8; x < plat.x + plat.width - 8; x += 12) {
        ctx.moveTo(x, y + 4);
        ctx.lineTo(x + 6, y + plat.height - 4);
      }
      ctx.stroke();
    } else if (plat.kind === 'fragile') {
      // Dry brown twig with visible crack
      crayonPill(ctx, plat.x, y, plat.width, plat.height - 2, '#9c6c42', '#4f331b', plat.seed);
      const mid = plat.x + plat.width / 2;
      ctx.strokeStyle = '#3d2410';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mid - 3, y + 1);
      ctx.lineTo(mid + 2, y + 7);
      ctx.lineTo(mid - 2, y + plat.height - 3);
      ctx.stroke();
    } else if (plat.kind === 'disappearing') {
      // Snow-dusted one-use branch
      crayonPill(ctx, plat.x, y, plat.width, plat.height, '#e8f2f7', '#6c8ea3', plat.seed);
      // Fluffy snow cap bumps
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(plat.x + 16, y + 2, 6, Math.PI, 0);
      ctx.arc(plat.x + plat.width / 2, y + 1, 7, Math.PI, 0);
      ctx.arc(plat.x + plat.width - 16, y + 2, 6, Math.PI, 0);
      ctx.fill();
    }

    if (plat.powerUp && !plat.powerUp.used) {
      this.drawPowerUp(ctx, plat.x + plat.powerUp.offsetX, y, plat.powerUp);
    }

    ctx.restore();
  }

  private drawPowerUp(
    ctx: CanvasRenderingContext2D,
    x: number,
    platY: number,
    pu: PowerUp
  ): void {
    ctx.save();
    if (pu.kind === 'spring') {
      // Candy-cane spring
      const h = 14 + pu.anim * 8;
      ctx.strokeStyle = '#d93838';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 7, platY);
      ctx.lineTo(x + 7, platY - h * 0.35);
      ctx.lineTo(x - 7, platY - h * 0.7);
      ctx.lineTo(x + 7, platY - h);
      ctx.stroke();

      // White candy-cane stripes + red cap
      ctx.fillStyle = '#fffdf8';
      ctx.strokeStyle = '#d93838';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 10, platY - h - 5, 20, 6, 3);
      ctx.fill();
      ctx.stroke();
    } else if (pu.kind === 'ornament') {
      // Shiny Christmas ornament trampoline
      ctx.fillStyle = '#d93838';
      ctx.strokeStyle = '#6b1919';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, platY - 10, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gold stripe & cap
      ctx.strokeStyle = '#f5c43d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - 9, platY - 10);
      ctx.lineTo(x + 9, platY - 10);
      ctx.stroke();

      ctx.fillStyle = '#f5c43d';
      ctx.fillRect(x - 4, platY - 23, 8, 4);
    } else if (pu.kind === 'jetpack') {
      // Star topper jetpack pickup
      crayonStar(ctx, x, platY - 15, 13, 6, '#f5c43d', '#8c6210', 0);
      ctx.fillStyle = '#fff9db';
      ctx.beginPath();
      ctx.arc(x - 2, platY - 17, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawHazard(
    ctx: CanvasRenderingContext2D,
    h: Hazard,
    elapsed: number
  ): void {
    ctx.save();
    ctx.translate(h.x, h.y);
    if (h.defeated) {
      ctx.rotate(elapsed * 8);
      ctx.globalAlpha = 0.7;
    }

    if (h.kind === 'gingerbread') {
      // Grumpy gingerbread man
      ctx.fillStyle = '#b56e35';
      ctx.strokeStyle = '#522e12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -4, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Little arms/body
      ctx.beginPath();
      ctx.roundRect(-14, 4, 28, 10, 5);
      ctx.fill();
      ctx.stroke();

      // Grumpy eyebrows + icing eyes
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.arc(-4.5, -5, 2.4, 0, Math.PI * 2);
      ctx.arc(4.5, -5, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -9);
      ctx.lineTo(-2, -7);
      ctx.moveTo(8, -9);
      ctx.lineTo(2, -7);
      ctx.stroke();

      // Grumpy frown
      ctx.strokeStyle = '#d93838';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 3, 4.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      // Swinging festive spiky ornament
      ctx.strokeStyle = '#8c6210';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -h.radius - 28);
      ctx.lineTo(0, -h.radius);
      ctx.stroke();

      ctx.fillStyle = '#8b3db8';
      ctx.strokeStyle = '#3f1857';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, h.radius - 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Mischievous eyes
      ctx.fillStyle = '#f5c43d';
      ctx.beginPath();
      ctx.arc(-5, -2, 3, 0, Math.PI * 2);
      ctx.arc(5, -2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d1c22';
      ctx.beginPath();
      ctx.arc(-5, -2, 1.4, 0, Math.PI * 2);
      ctx.arc(5, -2, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParticle(ctx: CanvasRenderingContext2D, p: Particle): void {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.shape === 'splinter') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size, -2, p.size * 2, 4);
    } else if (p.shape === 'star') {
      crayonStar(ctx, 0, 0, p.size, p.size * 0.45, p.color, '#7a5612', 0);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
