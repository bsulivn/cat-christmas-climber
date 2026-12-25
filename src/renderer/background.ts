import { WORLD_WIDTH } from '../game/constants';
import { CREAM, GOLD, INK, type Artwork } from './art';

interface BulbSpec {
  x: number;
  y: number;
  color: string;
  phase: number;
  speed: number;
}

interface StarSpec {
  x: number;
  y: number;
  r: number;
  twinkleSpeed: number;
  phase: number;
  kind: 'dot' | 'sparkle';
  color: string;
}

const TILE_W = WORLD_WIDTH; // 400 world px
const TILE_H = 768; // seamless vertical repeat (12 tiers * 64px)
const TILE_SCALE = 2; // 2x crisp Retina offscreen tile

const BULB_PALETTE = ['#ffe48a', '#ffd05c', '#ff926b', '#ffe8a3', '#8ee6cf'];

function seededRandom(seedStart: number) {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

export class PineBackground {
  private treeTile: HTMLCanvasElement;
  private bulbs: BulbSpec[] = [];
  private stars: StarSpec[] = [];
  private paperPattern: CanvasPattern | null = null;

  constructor(private art: Artwork) {
    this.treeTile = this.buildSeamlessTreeTile();
    this.stars = this.buildStarField();
  }

  private buildStarField(): StarSpec[] {
    const rand = seededRandom(20261225);
    const stars: StarSpec[] = [];
    for (let i = 0; i < 68; i++) {
      const marginBias = rand() < 0.8;
      const x = marginBias
        ? rand() < 0.5
          ? 6 + rand() * 76
          : WORLD_WIDTH - 82 + rand() * 76
        : 20 + rand() * (WORLD_WIDTH - 40);
      const y = rand() * TILE_H;
      const isSparkle = i % 5 === 0;
      stars.push({
        x,
        y,
        r: isSparkle ? 4.5 + rand() * 4.5 : 1 + rand() * 1.9,
        twinkleSpeed: 1.4 + rand() * 2.4,
        phase: rand() * Math.PI * 2,
        kind: isSparkle ? 'sparkle' : 'dot',
        color: i % 5 === 0 ? '#cfeaff' : i % 3 === 0 ? '#ffe79e' : '#fff7df',
      });
    }
    return stars;
  }

  /**
   * Pre-renders one seamless vertical tile of our handcrafted storybook Christmas tree:
   * 12 densely overlapping jagged evergreen bough skirts (zero exposed gaps or boxy trunk),
   * warm spruce highlights, soft snow-frosted branch tips, gracefully draped gold-bead &
   * cranberry garlands, and twinkling warm fairy-light strings.
   */
  private buildSeamlessTreeTile(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = TILE_W * TILE_SCALE;
    canvas.height = TILE_H * TILE_SCALE;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(TILE_SCALE, TILE_SCALE);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const cx = TILE_W / 2;

    // 12 densely overlapping evergreen tiers (stepY = 64px, skirt height ~112px -> lush overlap!)
    const tiers = 12;
    const stepY = TILE_H / tiers;
    const widths = [168, 154, 178, 160, 172, 150, 176, 158, 170, 152, 174, 162];

    // Render bottom-to-top with wrapped overflow indices so top and bottom edges wrap seamlessly
    for (let i = tiers + 2; i >= -2; i--) {
      const idx = ((i % tiers) + tiers) % tiers;
      const y = i * stepY;
      const halfW = widths[idx];
      this.drawEvergreenSkirt(ctx, cx, y, halfW, stepY * 1.9, idx);
    }

    // 3 gracefully curved festive garlands + fairy-light strings across the tree
    const festoons = 3;
    const festoonStep = TILE_H / festoons;
    for (let i = -1; i <= festoons; i++) {
      const idx = ((i % festoons) + festoons) % festoons;
      const dir = idx % 2 === 0 ? 1 : -1;
      const yStart = i * festoonStep + 34;
      const yEnd = yStart + festoonStep * 0.38;
      const xStart = cx - dir * 134;
      const xEnd = cx + dir * 140;
      const sagX = cx + dir * 8;
      const sagY = Math.max(yStart, yEnd) + 62;

      this.drawGarlandFestoon(
        ctx,
        xStart,
        yStart,
        sagX,
        sagY,
        xEnd,
        yEnd,
        i >= 0 && i < festoons,
        idx
      );
    }

    return canvas;
  }

  /**
   * Traces a lush, pointed evergreen pine skirt with organic jagged spruce tips.
   */
  private createPineSkirtPath(
    cx: number,
    topY: number,
    halfW: number,
    height: number,
    seedIdx: number
  ): Path2D {
    const p = new Path2D();
    const bottomY = topY + height;
    const drift = ((seedIdx % 3) - 1) * 5;
    const c = cx + drift;

    // Gentle dome apex tucked cleanly underneath the tier above
    p.moveTo(c - halfW * 0.56, topY);
    p.quadraticCurveTo(c, topY - 14, c + halfW * 0.56, topY);

    // Sweeping right outer pine bough edge with organic needle notches
    p.quadraticCurveTo(c + halfW * 0.84, topY + height * 0.28, c + halfW * 0.94, topY + height * 0.52);
    p.lineTo(c + halfW * 0.8, topY + height * 0.55);
    p.quadraticCurveTo(c + halfW * 0.96, topY + height * 0.72, c + halfW, bottomY - 14);

    // 7 organic pointed evergreen bough fronds sweeping across the bottom edge
    const fronds = 7;
    for (let f = fronds; f >= 1; f--) {
      const t1 = f / fronds;
      const t0 = (f - 1) / fronds;
      const tm = (t0 + t1) * 0.5;
      const x1 = c - halfW + t1 * halfW * 2;
      const x0 = c - halfW + t0 * halfW * 2;
      const xm = c - halfW + tm * halfW * 2;

      // Graceful downward tree-skirt arch toward the center
      const archTip = Math.sin(tm * Math.PI) * 20;
      const archValley = Math.sin(t0 * Math.PI) * 16;
      const tipVar = (((seedIdx * 5 + f * 3) % 5) - 2) * 3.2;

      // Pointed pine-frond tip then tucked notch up to the next frond
      p.quadraticCurveTo(
        (x1 + xm) * 0.5,
        bottomY + archTip + 4 + tipVar * 0.5,
        xm + tipVar * 0.6,
        bottomY + archTip + 14 + tipVar
      );
      p.quadraticCurveTo(
        (xm + x0) * 0.5,
        bottomY + archValley - 2,
        x0,
        bottomY + archValley - 11
      );
    }

    // Sweeping left outer pine bough edge back up to the tucked apex
    p.quadraticCurveTo(c - halfW * 0.96, topY + height * 0.72, c - halfW * 0.8, topY + height * 0.55);
    p.lineTo(c - halfW * 0.94, topY + height * 0.52);
    p.quadraticCurveTo(c - halfW * 0.84, topY + height * 0.28, c - halfW * 0.56, topY);
    p.closePath();
    return p;
  }

  private drawEvergreenSkirt(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    halfW: number,
    height: number,
    seedIdx: number
  ) {
    // Soft cast shadow falling onto the tier below
    ctx.save();
    ctx.translate(0, 7);
    const shadowPath = this.createPineSkirtPath(cx, topY, halfW * 1.01, height, seedIdx);
    ctx.fillStyle = 'rgba(5, 16, 26, 0.42)';
    ctx.fill(shadowPath);
    ctx.restore();

    // Main sculpted evergreen pine skirt
    const skirt = this.createPineSkirtPath(cx, topY, halfW, height, seedIdx);
    const grad = ctx.createLinearGradient(cx, topY, cx, topY + height + 24);
    if (seedIdx % 2 === 0) {
      grad.addColorStop(0, '#0f362d');
      grad.addColorStop(0.55, '#19503f');
      grad.addColorStop(1, '#246b51');
    } else {
      grad.addColorStop(0, '#0c2f29');
      grad.addColorStop(0.55, '#154739');
      grad.addColorStop(1, '#1f6149');
    }
    ctx.fillStyle = grad;
    ctx.fill(skirt);

    // Clipped interior painterly cel-shading & delicate spruce needle ribs
    ctx.save();
    ctx.clip(skirt);

    // Subtle deep core shadow under the upper overlapping bough
    ctx.beginPath();
    ctx.ellipse(cx, topY + 12, halfW * 0.88, height * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6, 24, 24, 0.48)';
    ctx.fill();

    // Soft moonlit highlights sweeping along the lower scalloped pine frond tips
    const fronds = 7;
    for (let f = 0; f < fronds; f++) {
      const t = (f + 0.5) / fronds;
      const fx = cx - halfW + t * halfW * 2;
      const arch = Math.sin(t * Math.PI) * 18;
      const fy = topY + height + arch - 6;

      ctx.beginPath();
      ctx.ellipse(fx, fy - 4, 15, 19, (t - 0.5) * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = f % 2 === 0 ? 'rgba(66, 158, 114, 0.22)' : 'rgba(50, 134, 98, 0.16)';
      ctx.fill();

      // Delicate hand-inked spruce vein curve
      ctx.beginPath();
      ctx.moveTo(fx - (t - 0.5) * 10, fy - 24);
      ctx.quadraticCurveTo(fx, fy - 10, fx + (t - 0.5) * 6, fy + 6);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(138, 224, 178, 0.18)';
      ctx.stroke();
    }

    // Soft snow frost dusting on alternating outer pine tips
    if (seedIdx % 2 === 0) {
      for (const dir of [-1, 1]) {
        const sx = cx + dir * halfW * 0.86;
        const sy = topY + height - 10;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 22, 9, dir * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(218, 244, 252, 0.24)';
        ctx.fill();
      }
    }

    ctx.restore();

    // Crisp dark-ink storybook outline around the entire bough skirt
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#0b1926';
    ctx.stroke(skirt);
  }

  private drawGarlandFestoon(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    recordBulbs: boolean,
    idx: number
  ) {
    ctx.save();

    // Soft cast shadow beneath draped garland
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 5);
    ctx.quadraticCurveTo(cx, cy + 6, x1, y1 + 5);
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(6, 16, 26, 0.42)';
    ctx.stroke();

    // Warm cream-gold ribbon garland
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.lineWidth = 5.4;
    ctx.strokeStyle = '#141e2e';
    ctx.stroke();

    ctx.lineWidth = 2.8;
    ctx.strokeStyle = '#e8c474';
    ctx.stroke();

    // Cream pearls & crimson holly berries along the swag
    const beadCount = 17;
    for (let b = 1; b < beadCount; b++) {
      const t = b / beadCount;
      const inv = 1 - t;
      const bx = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
      const by = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
      const isBerry = b % 4 === 0;
      ctx.beginPath();
      ctx.arc(bx, by, isBerry ? 3.8 : 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isBerry ? '#dc3e3e' : CREAM;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    // Draped fairy-light wire sweeping gracefully beneath
    const wireOffset = 16;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + wireOffset);
    ctx.quadraticCurveTo(cx, cy + wireOffset + 12, x1, y1 + wireOffset);
    ctx.lineWidth = 1.9;
    ctx.strokeStyle = '#0e1b24';
    ctx.stroke();

    const bulbCount = 8;
    for (let k = 1; k <= bulbCount; k++) {
      const t = k / (bulbCount + 1);
      const inv = 1 - t;
      const bx = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
      const by =
        inv * inv * (y0 + wireOffset) +
        2 * inv * t * (cy + wireOffset + 12) +
        t * t * (y1 + wireOffset) +
        4.5;
      const color = BULB_PALETTE[(idx * 5 + k) % BULB_PALETTE.length];

      // Socket cap
      ctx.fillStyle = '#18242e';
      ctx.fillRect(bx - 2.2, by - 6.5, 4.4, 3.6);

      // Soft warm glow baked gently onto the boughs
      const softHalo = ctx.createRadialGradient(bx, by, 1, bx, by, 20);
      softHalo.addColorStop(0, 'rgba(255, 224, 130, 0.48)');
      softHalo.addColorStop(1, 'rgba(255, 210, 96, 0)');
      ctx.fillStyle = softHalo;
      ctx.beginPath();
      ctx.arc(bx, by, 20, 0, Math.PI * 2);
      ctx.fill();

      // Bulb glass
      ctx.beginPath();
      ctx.ellipse(bx, by, 4.2, 5.4, 0, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = INK;
      ctx.stroke();

      // Specular glint
      ctx.beginPath();
      ctx.arc(bx - 1.3, by - 1.8, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      if (recordBulbs) {
        const wrappedY = ((by % TILE_H) + TILE_H) % TILE_H;
        this.bulbs.push({
          x: bx,
          y: wrappedY,
          color,
          phase: idx * 2.1 + k * 1.37,
          speed: 1.5 + ((idx + k) % 3) * 0.55,
        });
      }
    }

    ctx.restore();
  }

  private drawCrescentMoon(ctx: CanvasRenderingContext2D, camera: number) {
    const mx = 46;
    const my = 86 - ((camera * 0.022) % 300);
    if (my < -60) return;

    ctx.save();
    const glow = ctx.createRadialGradient(mx, my, 8, mx, my, 52);
    glow.addColorStop(0, 'rgba(255, 240, 186, 0.34)');
    glow.addColorStop(0.55, 'rgba(180, 216, 255, 0.1)');
    glow.addColorStop(1, 'rgba(180, 216, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(mx, my, 17, 0.38, Math.PI * 2 - 0.72, false);
    ctx.quadraticCurveTo(mx - 2, my - 2, mx + Math.cos(0.38) * 17, my + Math.sin(0.38) * 17);
    ctx.closePath();
    ctx.fillStyle = '#fff0b8';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#182442';
    ctx.stroke();
    ctx.restore();
  }

  private drawDistantForest(ctx: CanvasRenderingContext2D, camera: number, height: number) {
    const period = 420;
    const scroll = ((camera * 0.08) % period + period) % period;
    ctx.save();
    ctx.fillStyle = '#0c2038';
    for (let rep = -1; rep <= Math.ceil(height / period) + 1; rep++) {
      const baseY = rep * period - scroll;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(40, baseY + 55);
      ctx.lineTo(15, baseY + 62);
      ctx.lineTo(48, baseY + 135);
      ctx.lineTo(18, baseY + 144);
      ctx.lineTo(42, baseY + 230);
      ctx.lineTo(0, baseY + 260);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(WORLD_WIDTH, baseY + 90);
      ctx.lineTo(WORLD_WIDTH - 42, baseY + 155);
      ctx.lineTo(WORLD_WIDTH - 16, baseY + 165);
      ctx.lineTo(WORLD_WIDTH - 50, baseY + 245);
      ctx.lineTo(WORLD_WIDTH - 18, baseY + 255);
      ctx.lineTo(WORLD_WIDTH - 42, baseY + 345);
      ctx.lineTo(WORLD_WIDTH, baseY + 380);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  draw(ctx: CanvasRenderingContext2D, camera: number, height: number, time: number): void {
    // 1. Deep starry Midnight Pine winter sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#071124');
    skyGrad.addColorStop(0.5, '#0f2342');
    skyGrad.addColorStop(1, '#14334d');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WORLD_WIDTH, height);

    const nightGlow = ctx.createRadialGradient(
      WORLD_WIDTH * 0.5,
      height * 0.26,
      20,
      WORLD_WIDTH * 0.5,
      height * 0.26,
      WORLD_WIDTH * 0.72
    );
    nightGlow.addColorStop(0, 'rgba(42, 108, 128, 0.22)');
    nightGlow.addColorStop(1, 'rgba(10, 24, 48, 0)');
    ctx.fillStyle = nightGlow;
    ctx.fillRect(0, 0, WORLD_WIDTH, height);

    // 2. Crescent moon & twinkling stars
    this.drawCrescentMoon(ctx, camera);

    const starTop = ((camera * 0.06) % TILE_H + TILE_H) % TILE_H;
    ctx.save();
    for (const s of this.stars) {
      const sy = ((s.y - starTop) % TILE_H + TILE_H) % TILE_H;
      if (sy > height + 16) continue;
      const pulse = 0.48 + 0.52 * Math.sin(time * s.twinkleSpeed + s.phase);
      ctx.globalAlpha = pulse;
      if (s.kind === 'sparkle') {
        const size = s.r * (0.85 + 0.35 * pulse);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.moveTo(s.x, sy - size);
        ctx.quadraticCurveTo(s.x, sy, s.x + size, sy);
        ctx.quadraticCurveTo(s.x, sy, s.x, sy + size);
        ctx.quadraticCurveTo(s.x, sy, s.x - size, sy);
        ctx.quadraticCurveTo(s.x, sy, s.x, sy - size);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // 3. Distant snowy pine silhouettes
    this.drawDistantForest(ctx, camera, height);

    // 4. Layered handcrafted Christmas tree tile (0.22x parallax)
    const treeTop = ((camera * 0.22) % TILE_H + TILE_H) % TILE_H;
    for (let y = -treeTop; y < height; y += TILE_H) {
      ctx.drawImage(this.treeTile, 0, y, TILE_W, TILE_H);
    }

    // 5. Live warm fairy-light twinkle glints
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bulbs) {
      const pulse = (0.45 + 0.55 * Math.sin(time * b.speed + b.phase)) ** 2;
      const size = 18 + pulse * 18;
      for (let offset = -TILE_H; offset <= TILE_H; offset += TILE_H) {
        const sy = b.y + offset - treeTop;
        if (sy < -24 || sy > height + 24) continue;
        ctx.globalAlpha = 0.24 + pulse * 0.44;
        ctx.drawImage(this.art.particles.glint, b.x - size / 2, sy - size / 2, size, size);
      }
    }
    ctx.restore();

    // 6. Subtle unified storybook print texture
    if (!this.paperPattern) {
      this.paperPattern = ctx.createPattern(this.art.paperTile, 'repeat');
    }
    if (this.paperPattern) {
      ctx.save();
      ctx.fillStyle = this.paperPattern;
      ctx.fillRect(0, 0, WORLD_WIDTH, height);
      ctx.restore();
    }

    // 7. Gentle multi-depth drifting snowflakes
    ctx.save();
    for (let i = 0; i < 42; i++) {
      const isHeroFlake = i % 6 === 0;
      const parallax = isHeroFlake ? 0.42 : 0.3;
      const drift = Math.sin(i * 1.7 + time * (0.55 + (i % 4) * 0.12)) * (isHeroFlake ? 12 : 7);
      const x = ((i * 149 + 23) % WORLD_WIDTH) + drift;
      const span = height + 44;
      const rawY = i * 223 + time * (10 + (i % 11)) - camera * parallax;
      const y = ((rawY % span) + span) % span - 22;

      if (isHeroFlake) {
        const size = 11 + (i % 5) * 1.6;
        ctx.globalAlpha = 0.42 + 0.22 * Math.sin(time * 1.4 + i);
        ctx.drawImage(this.art.particles.snow, x - size / 2, y - size / 2, size, size);
      } else {
        const r = 1.2 + (i % 3) * 0.7;
        ctx.globalAlpha = 0.3 + 0.24 * Math.sin(time + i);
        ctx.fillStyle = i % 4 === 0 ? GOLD : '#eef7ff';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
