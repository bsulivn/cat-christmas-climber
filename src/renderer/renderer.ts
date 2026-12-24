import { WORLD_WIDTH } from '../game/constants';
import type { GameEngine } from '../game/engine';
import type { Hazard, Particle, Platform, PowerUp } from '../game/types';
import { renderBackground } from './background';
import { drawCat } from './cats';
import { crayonStar } from './crayon';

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
      ctx.strokeStyle = '#0d192e';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = '#fae18c';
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
    const cx = plat.x + plat.width / 2;
    const halfW = plat.width / 2;

    if (plat.kind === 'standard') {
      // Ruby-red glossy crayon ornament bauble (stable platform)
      this.drawOrnamentBauble(ctx, cx, y, halfW, {
        bodyTop: '#e33b3b',
        bodyBottom: '#9e1919',
        rimFill: '#f58478',
        rimStroke: '#ffd4a8',
        outline: '#5e0e0e',
        accent: 'gold-wave',
        hasCap: true,
      });
    } else if (plat.kind === 'disappearing') {
      // Mint/emerald frosted crayon ornament (one-use platform)
      this.drawOrnamentBauble(ctx, cx, y, halfW, {
        bodyTop: '#4cb888',
        bodyBottom: '#267855',
        rimFill: '#d8f7ec',
        rimStroke: '#eefcf7',
        outline: '#164d36',
        accent: 'frost-snow',
        hasCap: false,
      });
    } else if (plat.kind === 'moving-h' || plat.kind === 'moving-v') {
      // Subtle sparkle track for moving gold-tinsel ornament
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 225, 140, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      if (plat.kind === 'moving-h') {
        ctx.moveTo(Math.max(12, plat.baseX - plat.moveRange + halfW), y + 10);
        ctx.lineTo(Math.min(WORLD_WIDTH - 12, plat.baseX + plat.moveRange + halfW), y + 10);
      } else {
        ctx.moveTo(cx, plat.baseY - plat.moveRange + 8);
        ctx.lineTo(cx, plat.baseY + plat.moveRange + 8);
      }
      ctx.stroke();
      ctx.restore();

      // Gold / tinsel-wrapped moving ornament
      this.drawOrnamentBauble(ctx, cx, y, halfW, {
        bodyTop: '#f5c43d',
        bodyBottom: '#b87d14',
        rimFill: '#fff0b3',
        rimStroke: '#fff7d6',
        outline: '#6e4708',
        accent: 'gold-tinsel',
        hasCap: true,
      });
    } else if (plat.kind === 'fragile') {
      // Cracked icy-blue fragile glass ornament
      this.drawOrnamentBauble(ctx, cx, y, halfW, {
        bodyTop: '#7cc4e8',
        bodyBottom: '#3e7da8',
        rimFill: '#d6f0fc',
        rimStroke: '#eef8ff',
        outline: '#224b6b',
        accent: 'cracked-glass',
        hasCap: false,
      });
    }

    if (plat.powerUp && !plat.powerUp.used) {
      this.drawPowerUp(ctx, plat.x + plat.powerUp.offsetX, y, plat.powerUp);
    }

    ctx.restore();
  }

  private drawOrnamentBauble(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    halfW: number,
    style: {
      bodyTop: string;
      bodyBottom: string;
      rimFill: string;
      rimStroke: string;
      outline: string;
      accent: 'gold-wave' | 'frost-snow' | 'gold-tinsel' | 'cracked-glass';
      hasCap: boolean;
    }
  ): void {
    const bowlDepth = 22;

    ctx.save();
    // Soft drop shadow on the pine tree behind the ornament
    ctx.fillStyle = 'rgba(7, 16, 28, 0.38)';
    ctx.beginPath();
    ctx.ellipse(cx, topY + bowlDepth + 2, halfW * 0.88, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tilted gold ornament cap on top-right
    if (style.hasCap) {
      ctx.save();
      ctx.translate(cx + halfW * 0.62, topY - 1);
      ctx.rotate(0.45);
      ctx.fillStyle = '#e8b942';
      ctx.strokeStyle = '#6e4708';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-5, -6, 10, 7, 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -8, 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Rounded ornament belly (bowl silhouette)
    const grad = ctx.createLinearGradient(cx, topY, cx, topY + bowlDepth);
    grad.addColorStop(0, style.bodyTop);
    grad.addColorStop(1, style.bodyBottom);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, topY + 4);
    ctx.bezierCurveTo(
      cx - halfW,
      topY + bowlDepth + 4,
      cx + halfW,
      topY + bowlDepth + 4,
      cx + halfW,
      topY + 4
    );
    ctx.closePath();
    ctx.fill();

    // Belly ornament details
    if (style.accent === 'gold-wave') {
      ctx.strokeStyle = '#f5d26b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        const sx = cx + (i / 3.5) * (halfW - 6);
        const sy = topY + 13 + (i % 2 === 0 ? -2.2 : 2.2);
        if (i === -3) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    } else if (style.accent === 'frost-snow') {
      // Frosty dripping edge + tiny white snowflake dots
      ctx.fillStyle = '#e8fbf4';
      ctx.beginPath();
      ctx.arc(cx - halfW * 0.45, topY + 8, 4.2, 0, Math.PI);
      ctx.arc(cx, topY + 9, 5, 0, Math.PI);
      ctx.arc(cx + halfW * 0.45, topY + 8, 4.2, 0, Math.PI);
      ctx.fill();

      ctx.strokeStyle = 'rgba(235, 255, 250, 0.85)';
      ctx.lineWidth = 1.2;
      for (let a = 0; a < 3; a++) {
        const ang = (Math.PI / 3) * a;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(ang) * 4, topY + 15 - Math.sin(ang) * 4);
        ctx.lineTo(cx + Math.cos(ang) * 4, topY + 15 + Math.sin(ang) * 4);
        ctx.stroke();
      }
    } else if (style.accent === 'gold-tinsel') {
      ctx.strokeStyle = '#d93838';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = cx - halfW + 10; x < cx + halfW - 8; x += 12) {
        ctx.moveTo(x, topY + 8);
        ctx.lineTo(x + 6, topY + 18);
      }
      ctx.stroke();
    } else if (style.accent === 'cracked-glass') {
      ctx.strokeStyle = '#eef8ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 4, topY + 4);
      ctx.lineTo(cx + 3, topY + 11);
      ctx.lineTo(cx - 3, topY + 16);
      ctx.lineTo(cx + 2, topY + 21);
      ctx.stroke();
    }

    // Belly outline
    ctx.strokeStyle = style.outline;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, topY + 4);
    ctx.bezierCurveTo(
      cx - halfW,
      topY + bowlDepth + 4,
      cx + halfW,
      topY + bowlDepth + 4,
      cx + halfW,
      topY + 4
    );
    ctx.stroke();

    // Crisp flat-ish oval top landing ledge (100% readable on mobile)
    ctx.fillStyle = style.rimFill;
    ctx.strokeStyle = style.rimStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, topY + 4, halfW, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy specular highlight on the rim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - halfW * 0.35, topY + 3, halfW * 0.32, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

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
