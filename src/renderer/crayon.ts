/**
 * Deterministic PRNG for consistent hand-drawn crayon jitter per entity.
 */
export function seededRandom(seed: number): () => number {
  let s = Math.floor(seed * 2147483647) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Draws a hand-drawn crayon-style line with slight double-pass wobble.
 */
export function crayonLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.2,
  seed = 1,
  wobble = 1.4
): void {
  const rand = seededRandom(seed);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let pass = 0; pass < 2; pass++) {
    ctx.globalAlpha = pass === 0 ? 0.92 : 0.45;
    ctx.lineWidth = pass === 0 ? width : width * 0.65;
    ctx.beginPath();
    const mx = (x1 + x2) / 2 + (rand() - 0.5) * wobble * 2;
    const my = (y1 + y2) / 2 + (rand() - 0.5) * wobble * 2;
    ctx.moveTo(x1 + (rand() - 0.5) * wobble, y1 + (rand() - 0.5) * wobble);
    ctx.quadraticCurveTo(mx, my, x2 + (rand() - 0.5) * wobble, y2 + (rand() - 0.5) * wobble);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a filled & hand-outlined crayon rounded pill/box.
 */
export function crayonPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  seed = 1
): void {
  const rand = seededRandom(seed);
  const r = Math.min(h / 2, w / 2);

  ctx.save();
  // Soft crayon fill
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  // Subtle wax hatch texture inside
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let sx = x + 6; sx < x + w - 6; sx += 9) {
    ctx.moveTo(sx, y + 3 + rand() * 2);
    ctx.lineTo(sx + 4, y + h - 3 - rand() * 2);
  }
  ctx.stroke();

  // Hand-drawn double outline
  ctx.strokeStyle = stroke;
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = pass === 0 ? 2.1 : 1.2;
    ctx.globalAlpha = pass === 0 ? 0.92 : 0.5;
    const ox = (rand() - 0.5) * 1.4;
    const oy = (rand() - 0.5) * 1.4;
    ctx.beginPath();
    ctx.roundRect(x + ox, y + oy, w, h, r);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a hand-drawn 5-point star.
 */
export function crayonStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  fill: string,
  stroke = '#6b4d16',
  rotation = 0
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
