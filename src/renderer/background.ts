import { WORLD_WIDTH } from '../game/constants';
import { crayonLine, crayonStar, seededRandom } from './crayon';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  isCrystal: boolean;
}

const SNOWFLAKES: SnowFlake[] = Array.from({ length: 34 }, (_, i) => {
  const rand = seededRandom(i + 42);
  return {
    x: rand() * WORLD_WIDTH,
    y: rand() * 900,
    r: 1.6 + rand() * 2.6,
    speed: 18 + rand() * 30,
    drift: 8 + rand() * 16,
    phase: rand() * Math.PI * 2,
    isCrystal: i % 5 === 0,
  };
});

/**
 * Renders the Starry Midnight Pine Crayon background:
 * - Deep midnight-blue starry crayon sky (no graph paper or grid lines)
 * - Towering lush dark-green wax-crayon Christmas tree
 * - Draped silver & gold tinsel garland
 * - Glowing warm golden fairy lights
 * - Subtle hanging background ornaments & falling white crayon snowflakes
 */
export function renderBackground(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  score: number,
  elapsed: number
): void {
  // 1. Deep midnight-blue starry crayon sky
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewHeight);
  skyGrad.addColorStop(0, '#0d192e');
  skyGrad.addColorStop(0.45, '#152946');
  skyGrad.addColorStop(1, '#102138');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, viewHeight);

  // Subtle chalky night sky vignette/grain bands
  drawSkyStars(ctx, cameraY, viewHeight, elapsed);

  // 2. Towering lush dark-green Christmas tree
  drawMidnightPineTree(ctx, cameraY, viewHeight, score, elapsed);

  // 3. Gentle falling white crayon snowflakes
  drawSnow(ctx, viewHeight, elapsed, 0.72 + Math.min(0.22, score / 6000));
}

function drawSkyStars(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  elapsed: number
): void {
  const parallaxY = cameraY * 0.08;
  ctx.save();
  for (let i = 0; i < 36; i++) {
    const rand = seededRandom(i * 23 + 101);
    const sx = 10 + rand() * (WORLD_WIDTH - 20);
    const baseY = rand() * 960;
    const span = viewHeight + 100;
    const sy = (((baseY - parallaxY) % span) + span) % span - 50;
    const twinkle = 0.45 + 0.55 * Math.sin(elapsed * (1.8 + rand() * 2) + i * 1.9);

    if (i % 4 === 0) {
      // 4-point golden sparkle star
      drawFourPointStar(ctx, sx, sy, 4 + rand() * 4.5, twinkle);
    } else if (i % 7 === 0) {
      ctx.globalAlpha = 0.5 + twinkle * 0.45;
      crayonStar(ctx, sx, sy, 4.5 + rand() * 2.5, 2, '#f9dc7a', '#b58a24', i * 0.5);
    } else {
      ctx.globalAlpha = 0.3 + twinkle * 0.55;
      ctx.fillStyle = i % 3 === 0 ? '#fce79c' : '#dce8fa';
      ctx.beginPath();
      ctx.arc(sx, sy, 1 + rand() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  twinkle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.45 + twinkle * 0.5;
  ctx.fillStyle = '#fae18c';
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.14, -size * 0.14, size, 0);
  ctx.quadraticCurveTo(size * 0.14, size * 0.14, 0, size);
  ctx.quadraticCurveTo(-size * 0.14, size * 0.14, -size, 0);
  ctx.quadraticCurveTo(-size * 0.14, -size * 0.14, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMidnightPineTree(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  score: number,
  elapsed: number
): void {
  const parallaxY = cameraY * 0.24;
  const tierSpacing = 128;
  const firstTier = Math.floor((parallaxY - 220) / tierSpacing);
  const lastTier = Math.ceil((parallaxY + viewHeight + 220) / tierSpacing);

  // Subtle taper as player climbs very high toward the treetop
  const altitudeTaper = Math.max(0.72, 1 - Math.min(1, score / 12000) * 0.28);

  ctx.save();

  // Deep evergreen core trunk/center shadow
  const coreGrad = ctx.createLinearGradient(WORLD_WIDTH * 0.2, 0, WORLD_WIDTH * 0.8, 0);
  coreGrad.addColorStop(0, 'rgba(14, 42, 26, 0)');
  coreGrad.addColorStop(0.5, 'rgba(14, 42, 26, 0.85)');
  coreGrad.addColorStop(1, 'rgba(14, 42, 26, 0)');
  ctx.fillStyle = coreGrad;
  ctx.fillRect(0, 0, WORLD_WIDTH, viewHeight);

  for (let tier = firstTier; tier <= lastTier; tier++) {
    const sy = tier * tierSpacing - parallaxY;
    const rand = seededRandom(Math.abs(tier * 37 + 13));
    const halfW = (170 + rand() * 34) * altitudeTaper;

    // 1. Dark shadow bough layer
    ctx.fillStyle = '#143622';
    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH / 2, sy - 86);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2 - halfW * 0.55, sy - 10, WORLD_WIDTH / 2 - halfW, sy + 50);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2, sy + 28, WORLD_WIDTH / 2 + halfW, sy + 50);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2 + halfW * 0.55, sy - 10, WORLD_WIDTH / 2, sy - 86);
    ctx.closePath();
    ctx.fill();

    // 2. Rich mid-pine crayon bough layer
    ctx.fillStyle = '#1f4d30';
    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH / 2, sy - 76);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2 - halfW * 0.5, sy - 12, WORLD_WIDTH / 2 - halfW * 0.92, sy + 38);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2, sy + 18, WORLD_WIDTH / 2 + halfW * 0.92, sy + 38);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2 + halfW * 0.5, sy - 12, WORLD_WIDTH / 2, sy - 76);
    ctx.closePath();
    ctx.fill();

    // 3. Feathery wax-crayon pine needle strokes
    const needleCount = 12;
    for (let n = 0; n < needleCount; n++) {
      const side = n % 2 === 0 ? -1 : 1;
      const t = (Math.floor(n / 2) + 0.5) / (needleCount / 2);
      const bx = WORLD_WIDTH / 2 + side * (halfW * 0.16 + t * halfW * 0.72);
      const by = sy - 38 + t * 72;
      const tipX = bx + side * (16 + rand() * 14);
      const tipY = by + 8 + rand() * 10;
      crayonLine(
        ctx,
        bx,
        by,
        tipX,
        tipY,
        n % 3 === 0 ? '#3a7549' : '#2a5e39',
        2.3,
        tier * 17 + n,
        1.8
      );
    }

    // 4. Draped silver & gold tinsel garland curving across the bough
    const tinselStartX = WORLD_WIDTH / 2 - halfW * 0.78;
    const tinselEndX = WORLD_WIDTH / 2 + halfW * 0.78;
    const tilt = (tier % 2 === 0 ? 1 : -1) * 18;
    drawTinselGarland(
      ctx,
      tinselStartX,
      sy + 6 - tilt,
      WORLD_WIDTH / 2,
      sy + 32,
      tinselEndX,
      sy + 6 + tilt,
      tier
    );

    // 5. Glowing warm golden fairy lights draped along a dark wire
    drawFairyLights(
      ctx,
      tinselStartX + 12,
      sy + 14 + tilt * 0.6,
      WORLD_WIDTH / 2,
      sy + 42,
      tinselEndX - 12,
      sy + 14 - tilt * 0.6,
      tier,
      elapsed
    );

    // 6. Subtle hanging background red ornament tucked on alternating sides
    if (Math.abs(tier) % 2 === 0) {
      const side = tier % 4 === 0 ? -1 : 1;
      const ox = WORLD_WIDTH / 2 + side * (halfW * 0.56);
      const oy = sy + 24;
      drawBackgroundBauble(ctx, ox, oy);
    }
  }

  ctx.restore();
}

function drawTinselGarland(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  seed: number
): void {
  const rand = seededRandom(Math.abs(seed * 53 + 9));
  ctx.save();

  // Soft silver-gold glow core
  ctx.strokeStyle = 'rgba(235, 240, 248, 0.42)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  // Fuzzy tinsel bristles along the curve
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    const angle = rand() * Math.PI * 2;
    const len = 3.5 + rand() * 4.5;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(247, 217, 128, 0.72)' : 'rgba(232, 240, 250, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - Math.cos(angle) * len, py - Math.sin(angle) * len);
    ctx.lineTo(px + Math.cos(angle) * len, py + Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFairyLights(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  tier: number,
  elapsed: number
): void {
  ctx.save();
  // Dark wire
  ctx.strokeStyle = 'rgba(12, 28, 18, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();

  const bulbCount = 6;
  for (let i = 0; i < bulbCount; i++) {
    const t = (i + 0.5) / bulbCount;
    const inv = 1 - t;
    const bx = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const by = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    const twinkle = 0.6 + 0.4 * Math.sin(elapsed * 2.8 + tier * 1.3 + i * 1.9);

    // Warm golden halo
    const halo = ctx.createRadialGradient(bx, by, 1, bx, by, 13 * twinkle + 4);
    halo.addColorStop(0, `rgba(255, 234, 150, ${0.52 * twinkle})`);
    halo.addColorStop(1, 'rgba(255, 210, 90, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(bx, by, 16, 0, Math.PI * 2);
    ctx.fill();

    // Bright bulb core
    ctx.fillStyle = '#fff5c4';
    ctx.beginPath();
    ctx.ellipse(bx, by, 2.7, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBackgroundBauble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.save();
  // Gold hanging string
  ctx.strokeStyle = 'rgba(224, 184, 86, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x, y - 22);
  ctx.lineTo(x, y - 10);
  ctx.stroke();

  // Soft red bauble
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#a82626';
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fill();

  // Specular highlight
  ctx.fillStyle = 'rgba(255, 225, 210, 0.55)';
  ctx.beginPath();
  ctx.ellipse(x - 3.5, y - 3.5, 3, 2, -0.5, 0, Math.PI * 2);
  ctx.fill();

  // Gold cap
  ctx.fillStyle = '#d9ae48';
  ctx.fillRect(x - 3, y - 13, 6, 3.5);
  ctx.restore();
}

function drawSnow(
  ctx: CanvasRenderingContext2D,
  viewHeight: number,
  elapsed: number,
  opacity: number
): void {
  ctx.save();
  for (const flake of SNOWFLAKES) {
    const y = ((flake.y + elapsed * flake.speed) % (viewHeight + 24)) - 12;
    const x =
      (((flake.x + Math.sin(elapsed * 1.1 + flake.phase) * flake.drift) % WORLD_WIDTH) +
        WORLD_WIDTH) %
      WORLD_WIDTH;
    ctx.globalAlpha = opacity * 0.85;

    if (flake.isCrystal) {
      // Little 6-spoke hand-drawn snowflake
      ctx.strokeStyle = '#eef5ff';
      ctx.lineWidth = 1.2;
      const r = flake.r + 2.5;
      ctx.beginPath();
      for (let a = 0; a < 3; a++) {
        const ang = (Math.PI / 3) * a + elapsed * 0.3;
        ctx.moveTo(x - Math.cos(ang) * r, y - Math.sin(ang) * r);
        ctx.lineTo(x + Math.cos(ang) * r, y + Math.sin(ang) * r);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = '#f2f7ff';
      ctx.beginPath();
      ctx.arc(x, y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
