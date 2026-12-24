import { WORLD_WIDTH } from '../game/constants';
import { crayonLine, crayonStar, seededRandom } from './crayon';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
}

const SNOWFLAKES: SnowFlake[] = Array.from({ length: 28 }, (_, i) => {
  const rand = seededRandom(i + 42);
  return {
    x: rand() * WORLD_WIDTH,
    y: rand() * 900,
    r: 1.8 + rand() * 2.4,
    speed: 22 + rand() * 34,
    drift: 10 + rand() * 18,
    phase: rand() * Math.PI * 2,
  };
});

/**
 * Renders the cream graph-paper notebook background, evolving Christmas tree,
 * fairy lights, margin doodles, and gentle falling snow.
 */
export function renderBackground(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  score: number,
  elapsed: number
): void {
  // Altitude blend: 0 (lower tree) -> 1 (starry treetop night sky)
  const nightBlend = Math.max(0, Math.min(1, (score - 3200) / 3600));

  // 1. Notebook paper base
  const paperR = Math.round(251 - nightBlend * 28);
  const paperG = Math.round(246 - nightBlend * 24);
  const paperB = Math.round(233 + nightBlend * 10);
  ctx.fillStyle = `rgb(${paperR}, ${paperG}, ${paperB})`;
  ctx.fillRect(0, 0, WORLD_WIDTH, viewHeight);

  // Subtle starry night wash at high altitude
  if (nightBlend > 0.02) {
    const grad = ctx.createLinearGradient(0, 0, 0, viewHeight);
    grad.addColorStop(0, `rgba(28, 42, 82, ${nightBlend * 0.28})`);
    grad.addColorStop(1, `rgba(52, 76, 128, ${nightBlend * 0.1})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_WIDTH, viewHeight);
  }

  // 2. Graph-paper grid (scrolls with camera)
  const gridSize = 24;
  const offsetY = ((-cameraY * 0.35) % gridSize + gridSize) % gridSize;
  ctx.save();
  ctx.strokeStyle =
    nightBlend > 0.5
      ? 'rgba(130, 165, 215, 0.22)'
      : 'rgba(145, 182, 214, 0.26)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = gridSize; x < WORLD_WIDTH; x += gridSize) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, viewHeight);
  }
  for (let y = offsetY; y < viewHeight; y += gridSize) {
    ctx.moveTo(0, Math.floor(y) + 0.5);
    ctx.lineTo(WORLD_WIDTH, Math.floor(y) + 0.5);
  }
  ctx.stroke();

  // Red notebook margin line
  ctx.strokeStyle = 'rgba(218, 108, 108, 0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(34.5, 0);
  ctx.lineTo(34.5, viewHeight);
  ctx.stroke();
  ctx.restore();

  // 3. Towering hand-drawn Christmas tree silhouette in parallax
  drawChristmasTreeParallax(ctx, cameraY, viewHeight, score, elapsed, nightBlend);

  // 4. Twinkling night stars in upper zones
  if (nightBlend > 0.1) {
    drawNightStars(ctx, cameraY, viewHeight, elapsed, nightBlend);
  }

  // 5. Subtle falling snow
  drawSnow(ctx, viewHeight, elapsed, 0.45 + Math.min(0.45, score / 4500));
}

function drawChristmasTreeParallax(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  score: number,
  elapsed: number,
  nightBlend: number
): void {
  const parallaxY = cameraY * 0.22;
  const tierSpacing = 155;
  const firstTier = Math.floor((parallaxY - 220) / tierSpacing);
  const lastTier = Math.ceil((parallaxY + viewHeight + 220) / tierSpacing);

  ctx.save();
  // Soft tree trunk down the center
  const trunkWidth = Math.max(18, 44 - nightBlend * 22);
  ctx.fillStyle = 'rgba(138, 96, 62, 0.14)';
  ctx.fillRect(WORLD_WIDTH / 2 - trunkWidth / 2, 0, trunkWidth, viewHeight);

  // Layered pine boughs
  for (let tier = firstTier; tier <= lastTier; tier++) {
    const sy = tier * tierSpacing - parallaxY;
    const rand = seededRandom(Math.abs(tier * 31 + 7));
    const widthScale = Math.max(0.42, 1 - nightBlend * 0.42);
    const halfW = (135 + rand() * 35) * widthScale;

    // Soft crayon green triangle bough
    ctx.fillStyle =
      nightBlend > 0.5
        ? 'rgba(54, 118, 86, 0.16)'
        : 'rgba(62, 138, 78, 0.14)';
    ctx.beginPath();
    ctx.moveTo(WORLD_WIDTH / 2, sy - 70);
    ctx.lineTo(WORLD_WIDTH / 2 - halfW, sy + 52);
    ctx.quadraticCurveTo(WORLD_WIDTH / 2, sy + 32, WORLD_WIDTH / 2 + halfW, sy + 52);
    ctx.closePath();
    ctx.fill();

    // Hand-drawn crayon pine outline
    crayonLine(
      ctx,
      WORLD_WIDTH / 2,
      sy - 70,
      WORLD_WIDTH / 2 - halfW,
      sy + 52,
      'rgba(45, 108, 62, 0.22)',
      2,
      tier * 3 + 1,
      2.2
    );
    crayonLine(
      ctx,
      WORLD_WIDTH / 2,
      sy - 70,
      WORLD_WIDTH / 2 + halfW,
      sy + 52,
      'rgba(45, 108, 62, 0.22)',
      2,
      tier * 3 + 2,
      2.2
    );

    // Fairy light garland draping across the bough
    const lightCount = 5;
    const lightColors = ['#f5c43d', '#e8534a', '#5db56c', '#5ca4e8'];
    for (let i = 0; i < lightCount; i++) {
      const t = (i + 0.5) / lightCount;
      const lx = WORLD_WIDTH / 2 - halfW * 0.72 + t * halfW * 1.44;
      const sag = Math.sin(t * Math.PI) * 18;
      const ly = sy + 18 + sag;
      const twinkle = 0.55 + 0.45 * Math.sin(elapsed * 3.2 + tier + i * 1.7);

      ctx.fillStyle = lightColors[(Math.abs(tier) + i) % lightColors.length];
      ctx.globalAlpha = 0.35 + twinkle * 0.35;
      ctx.beginPath();
      ctx.arc(lx, ly, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Mid-tree background ornament doodle (Zone 2+)
    if (score > 1200 && Math.abs(tier) % 2 === 0) {
      const ox = WORLD_WIDTH / 2 + (rand() - 0.5) * halfW * 1.1;
      const oy = sy + 26;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(217, 68, 68, 0.22)' : 'rgba(235, 184, 52, 0.24)';
      ctx.beginPath();
      ctx.arc(ox, oy, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little margin doodle on left of red line
    if (Math.abs(tier) % 2 === 1) {
      crayonStar(
        ctx,
        17,
        sy,
        5.5,
        2.5,
        'rgba(240, 195, 70, 0.42)',
        'rgba(150, 115, 35, 0.35)',
        tier * 0.4
      );
    }
  }
  ctx.restore();
}

function drawNightStars(
  ctx: CanvasRenderingContext2D,
  cameraY: number,
  viewHeight: number,
  elapsed: number,
  nightBlend: number
): void {
  const parallaxY = cameraY * 0.1;
  ctx.save();
  for (let i = 0; i < 16; i++) {
    const rand = seededRandom(i * 19 + 101);
    const sx = 24 + rand() * (WORLD_WIDTH - 48);
    const baseY = rand() * 900;
    const sy = ((baseY - parallaxY) % (viewHeight + 80) + (viewHeight + 80)) % (viewHeight + 80) - 40;
    const twinkle = 0.5 + 0.5 * Math.sin(elapsed * 2.6 + i * 2.1);
    ctx.globalAlpha = nightBlend * (0.35 + twinkle * 0.55);
    crayonStar(ctx, sx, sy, 4 + rand() * 3, 2, '#f9dc72', '#c49b2d', i);
  }
  ctx.restore();
}

function drawSnow(
  ctx: CanvasRenderingContext2D,
  viewHeight: number,
  elapsed: number,
  opacity: number
): void {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (const flake of SNOWFLAKES) {
    const y = (flake.y + elapsed * flake.speed) % (viewHeight + 20) - 10;
    const x =
      ((flake.x + Math.sin(elapsed * 1.1 + flake.phase) * flake.drift) % WORLD_WIDTH +
        WORLD_WIDTH) %
      WORLD_WIDTH;
    ctx.globalAlpha = opacity * 0.85;
    ctx.beginPath();
    ctx.arc(x, y, flake.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
