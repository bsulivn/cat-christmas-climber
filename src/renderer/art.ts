import type { PlatformKind } from '../game/types';

export const INK = '#161224';
export const INK_SOFT = '#231e36';
export const CREAM = '#fff5e0';
export const GOLD = '#ffd468';
export const GOLD_DEEP = '#c7831e';

export type PlatformVisualKind = 'standard' | 'disappearing' | 'moving' | 'fragile';

export interface Artwork {
  platforms: Record<PlatformVisualKind, HTMLCanvasElement>;
  pickups: {
    spring: HTMLCanvasElement;
    ornament: HTMLCanvasElement;
    jetpack: HTMLCanvasElement;
  };
  particles: {
    snow: HTMLCanvasElement;
    star: HTMLCanvasElement;
    glint: HTMLCanvasElement;
    splinter: HTMLCanvasElement;
  };
  paperTile: HTMLCanvasElement;
}

export function platformVisualKind(kind: PlatformKind): PlatformVisualKind {
  if (kind === 'moving-h' || kind === 'moving-v') return 'moving';
  return kind;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [canvas, ctx];
}

function createBowlPath(cx: number, rimY: number, rx: number, depth: number): Path2D {
  const path = new Path2D();
  path.moveTo(cx - rx, rimY);
  path.bezierCurveTo(
    cx - rx * 1.02, rimY + depth * 0.72,
    cx - rx * 0.56, rimY + depth,
    cx, rimY + depth
  );
  path.bezierCurveTo(
    cx + rx * 0.56, rimY + depth,
    cx + rx * 1.02, rimY + depth * 0.72,
    cx + rx, rimY
  );
  path.closePath();
  return path;
}

function drawOrnamentCap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  metalLight: string,
  metalMid: string,
  metalDark: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Hanging wire ring
  ctx.beginPath();
  ctx.arc(0, -14, 7.5, 0, Math.PI * 2);
  ctx.lineWidth = 6.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = metalLight;
  ctx.stroke();

  // Fluted metallic collar cap
  ctx.beginPath();
  ctx.roundRect(-11, -9, 22, 13, 4);
  const grad = ctx.createLinearGradient(-11, 0, 11, 0);
  grad.addColorStop(0, metalDark);
  grad.addColorStop(0.35, metalLight);
  grad.addColorStop(0.75, metalMid);
  grad.addColorStop(1, metalDark);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Subtle flute ribs
  ctx.beginPath();
  ctx.moveTo(-4, -7);
  ctx.lineTo(-4, 2);
  ctx.moveTo(4, -7);
  ctx.lineTo(4, 2);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = metalDark;
  ctx.stroke();

  ctx.restore();
}

function drawPlatformStandard(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(264, 180);
  const cx = 132;
  const rimY = 62;
  const rx = 104;
  const ry = 22;
  const depth = 94;
  const bowl = createBowlPath(cx, rimY, rx, depth);

  drawOrnamentCap(ctx, cx + rx * 0.8, rimY - 12, 0.42, '#fff0b2', '#f2bd49', '#a66b18');

  const bodyGrad = ctx.createLinearGradient(cx, rimY, cx, rimY + depth);
  bodyGrad.addColorStop(0, '#e34242');
  bodyGrad.addColorStop(0.55, '#c4242b');
  bodyGrad.addColorStop(1, '#82131c');
  ctx.fillStyle = bodyGrad;
  ctx.fill(bowl);

  ctx.save();
  ctx.clip(bowl);

  ctx.beginPath();
  ctx.ellipse(cx + 8, rimY + depth + 4, rx * 0.98, depth * 0.52, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(65, 8, 20, 0.38)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.64, rimY + depth * 0.34, 16, 36, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 224, 204, 0.28)';
  ctx.fill();

  const bandY = rimY + 42;
  ctx.beginPath();
  ctx.moveTo(cx - rx - 4, bandY - 11);
  ctx.quadraticCurveTo(cx, bandY + 12, cx + rx + 4, bandY - 11);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#ffd977';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - rx - 4, bandY + 16);
  ctx.quadraticCurveTo(cx, bandY + 38, cx + rx + 4, bandY + 16);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#f5be4c';
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = cx - rx + t * rx * 2;
    const curveY = bandY + 12 * (1 - (2 * t - 1) ** 2);
    const wave = Math.sin(t * Math.PI * 8) * 9;
    if (i === 0) ctx.moveTo(x, curveY + wave);
    else ctx.lineTo(x, curveY + wave);
  }
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffe599';
  ctx.stroke();

  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const x = cx - rx + t * rx * 2;
    const curveY = bandY + 3 + 12 * (1 - (2 * t - 1) ** 2);
    ctx.beginPath();
    ctx.arc(x, curveY, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fff1be';
    ctx.fill();
  }

  ctx.restore();

  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke(bowl);

  ctx.beginPath();
  ctx.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI * 2);
  const topGrad = ctx.createLinearGradient(cx, rimY - ry, cx, rimY + ry);
  topGrad.addColorStop(0, '#ff8d7a');
  topGrad.addColorStop(0.55, '#e84d46');
  topGrad.addColorStop(1, '#c92d31');
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx - 18, rimY - 4, rx * 0.62, ry * 0.44, -0.04, Math.PI * 1.08, Math.PI * 1.88);
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = 'rgba(255, 240, 224, 0.72)';
  ctx.stroke();

  return canvas;
}

function drawPlatformDisappearing(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(264, 168);
  const cx = 132;
  const rimY = 48;
  const rx = 104;
  const ry = 21;
  const depth = 98;
  const bowl = createBowlPath(cx, rimY, rx, depth);

  drawOrnamentCap(ctx, cx + rx * 0.8, rimY - 12, 0.4, '#f2fbff', '#b8d7e6', '#618294');

  const bodyGrad = ctx.createLinearGradient(cx, rimY, cx, rimY + depth);
  bodyGrad.addColorStop(0, '#72e0bc');
  bodyGrad.addColorStop(0.55, '#3ab091');
  bodyGrad.addColorStop(1, '#1f6d63');
  ctx.fillStyle = bodyGrad;
  ctx.fill(bowl);

  ctx.save();
  ctx.clip(bowl);

  ctx.beginPath();
  ctx.ellipse(cx + 10, rimY + depth + 6, rx, depth * 0.48, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(13, 56, 58, 0.42)';
  ctx.fill();

  const flakes = [
    [cx - 48, rimY + 56, 11],
    [cx, rimY + 66, 14],
    [cx + 48, rimY + 56, 11],
  ];
  ctx.strokeStyle = 'rgba(235, 255, 248, 0.84)';
  ctx.lineWidth = 2.6;
  for (const [fx, fy, fr] of flakes) {
    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(fx - Math.cos(ang) * fr, fy - Math.sin(ang) * fr);
      ctx.lineTo(fx + Math.cos(ang) * fr, fy + Math.sin(ang) * fr);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(fx, fy, 3, 0, Math.PI * 2);
    ctx.fillStyle = '#eafff8';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(cx - rx - 4, rimY - 4);
  ctx.lineTo(cx - rx - 4, rimY + 26);
  ctx.bezierCurveTo(cx - 86, rimY + 42, cx - 72, rimY + 18, cx - 58, rimY + 24);
  ctx.bezierCurveTo(cx - 44, rimY + 30, cx - 42, rimY + 48, cx - 28, rimY + 46);
  ctx.bezierCurveTo(cx - 14, rimY + 44, cx - 12, rimY + 22, cx + 4, rimY + 26);
  ctx.bezierCurveTo(cx + 18, rimY + 30, cx + 22, rimY + 50, cx + 36, rimY + 46);
  ctx.bezierCurveTo(cx + 50, rimY + 42, cx + 54, rimY + 22, cx + 68, rimY + 28);
  ctx.bezierCurveTo(cx + 82, rimY + 34, cx + 92, rimY + 38, cx + rx + 4, rimY + 20);
  ctx.lineTo(cx + rx + 4, rimY - 4);
  ctx.closePath();
  ctx.fillStyle = '#eefcf8';
  ctx.fill();
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.restore();

  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke(bowl);

  ctx.beginPath();
  ctx.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI * 2);
  const topGrad = ctx.createLinearGradient(cx, rimY - ry, cx, rimY + ry);
  topGrad.addColorStop(0, '#ffffff');
  topGrad.addColorStop(0.65, '#daf7ef');
  topGrad.addColorStop(1, '#a5e5d5');
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx - 16, rimY - 3, rx * 0.56, ry * 0.42, 0, Math.PI * 1.1, Math.PI * 1.88);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  return canvas;
}

function drawPlatformMoving(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(264, 180);
  const cx = 132;
  const rimY = 62;
  const rx = 104;
  const ry = 22;
  const depth = 94;
  const bowl = createBowlPath(cx, rimY, rx, depth);

  drawOrnamentCap(ctx, cx + rx * 0.8, rimY - 12, 0.42, '#fff6cc', '#e8b846', '#8f5b10');

  const bodyGrad = ctx.createLinearGradient(cx, rimY, cx, rimY + depth);
  bodyGrad.addColorStop(0, '#ffd86b');
  bodyGrad.addColorStop(0.55, '#e2a327');
  bodyGrad.addColorStop(1, '#9c600e');
  ctx.fillStyle = bodyGrad;
  ctx.fill(bowl);

  ctx.save();
  ctx.clip(bowl);

  ctx.beginPath();
  ctx.ellipse(cx + 8, rimY + depth + 4, rx * 0.98, depth * 0.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(102, 54, 6, 0.36)';
  ctx.fill();

  const bandY = rimY + 44;
  ctx.beginPath();
  ctx.moveTo(cx - rx - 6, bandY - 8);
  ctx.quadraticCurveTo(cx, bandY + 14, cx + rx + 6, bandY - 8);
  ctx.lineTo(cx + rx + 6, bandY + 14);
  ctx.quadraticCurveTo(cx, bandY + 36, cx - rx - 6, bandY + 14);
  ctx.closePath();
  ctx.fillStyle = '#247855';
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  for (let i = -3; i <= 3; i++) {
    const x = cx + i * 28;
    const t = (x - (cx - rx)) / (rx * 2);
    const y = bandY + 4 + 11 * (1 - (2 * t - 1) ** 2);
    ctx.beginPath();
    ctx.moveTo(x, y - 6.5);
    ctx.lineTo(x + 6.5, y);
    ctx.lineTo(x, y + 6.5);
    ctx.lineTo(x - 6.5, y);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#ffeb99' : '#e84848';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.62, rimY + depth * 0.3, 14, 32, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 250, 224, 0.38)';
  ctx.fill();

  ctx.restore();

  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke(bowl);

  ctx.beginPath();
  ctx.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI * 2);
  const topGrad = ctx.createLinearGradient(cx, rimY - ry, cx, rimY + ry);
  topGrad.addColorStop(0, '#fff4bd');
  topGrad.addColorStop(0.55, '#f7c548');
  topGrad.addColorStop(1, '#d18e1d');
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(cx - 18, rimY - 4, rx * 0.6, ry * 0.42, -0.03, Math.PI * 1.08, Math.PI * 1.88);
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = 'rgba(255, 253, 238, 0.85)';
  ctx.stroke();

  return canvas;
}

function drawPlatformFragile(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(264, 180);
  const cx = 132;
  const rimY = 62;
  const rx = 104;
  const ry = 22;
  const depth = 94;
  const bowl = createBowlPath(cx, rimY, rx, depth);

  drawOrnamentCap(ctx, cx + rx * 0.8, rimY - 12, 0.42, '#eaf8ff', '#9fc4dc', '#4b6e87');

  const bodyGrad = ctx.createLinearGradient(cx, rimY, cx, rimY + depth);
  bodyGrad.addColorStop(0, '#a6e2ff');
  bodyGrad.addColorStop(0.55, '#64b2de');
  bodyGrad.addColorStop(1, '#316a99');
  ctx.fillStyle = bodyGrad;
  ctx.fill(bowl);

  ctx.save();
  ctx.clip(bowl);

  ctx.beginPath();
  ctx.moveTo(cx - rx, rimY);
  ctx.lineTo(cx - 34, rimY + 54);
  ctx.lineTo(cx - 64, rimY + depth);
  ctx.lineTo(cx - rx, rimY + depth);
  ctx.closePath();
  ctx.fillStyle = 'rgba(220, 246, 255, 0.34)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx + 12, rimY + 24);
  ctx.lineTo(cx + 68, rimY + 14);
  ctx.lineTo(cx + 92, rimY + 76);
  ctx.lineTo(cx + 22, rimY + depth);
  ctx.closePath();
  ctx.fillStyle = 'rgba(22, 62, 102, 0.28)';
  ctx.fill();

  const cracks: Array<[number, number][]> = [
    [[cx - 36, rimY + 10], [cx - 24, rimY + 34], [cx - 42, rimY + 56], [cx - 22, rimY + 86]],
    [[cx - 24, rimY + 34], [cx - 4, rimY + 46], [cx + 6, rimY + 72]],
    [[cx + 38, rimY + 14], [cx + 24, rimY + 40], [cx + 46, rimY + 62], [cx + 30, rimY + 90]],
    [[cx + 24, rimY + 40], [cx + 8, rimY + 52]],
  ];

  ctx.lineWidth = 4.5;
  ctx.strokeStyle = 'rgba(235, 251, 255, 0.78)';
  for (const pts of cracks) {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x + 2, y + 1.5) : ctx.lineTo(x + 2, y + 1.5)));
    ctx.stroke();
  }

  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  for (const pts of cracks) {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  ctx.restore();

  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke(bowl);

  ctx.beginPath();
  ctx.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI * 2);
  const topGrad = ctx.createLinearGradient(cx, rimY - ry, cx, rimY + ry);
  topGrad.addColorStop(0, '#eefaff');
  topGrad.addColorStop(0.6, '#b7e6ff');
  topGrad.addColorStop(1, '#79c2e8');
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 32, rimY - 14);
  ctx.lineTo(cx - 22, rimY - 1);
  ctx.lineTo(cx - 36, rimY + 12);
  ctx.moveTo(cx + 30, rimY - 12);
  ctx.lineTo(cx + 42, rimY + 2);
  ctx.lineTo(cx + 36, rimY + 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();

  return canvas;
}

function drawPickupSpring(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(120, 132);
  const cx = 60;

  ctx.beginPath();
  ctx.roundRect(cx - 30, 110, 60, 14, 7);
  ctx.fillStyle = '#e8b339';
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  const coils = [
    [cx - 24, 110, cx + 24, 92],
    [cx + 24, 92, cx - 24, 74],
    [cx - 24, 74, cx + 24, 56],
    [cx + 24, 56, cx - 22, 38],
  ];

  for (const [x1, y1, x2, y2] of coils) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = 17;
    ctx.strokeStyle = INK;
    ctx.stroke();

    ctx.lineWidth = 10;
    ctx.strokeStyle = '#fff7eb';
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.setLineDash([8, 10]);
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#e0353b';
    ctx.stroke();
    ctx.restore();
  }

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + dir * 24, 34);
    ctx.rotate(dir * 0.35);
    ctx.beginPath();
    ctx.ellipse(dir * 8, 0, 14, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2d9458';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.roundRect(cx - 34, 16, 68, 22, 11);
  const capGrad = ctx.createLinearGradient(cx, 16, cx, 38);
  capGrad.addColorStop(0, '#ff6859');
  capGrad.addColorStop(0.55, '#db2e34');
  capGrad.addColorStop(1, '#9e1922');
  ctx.fillStyle = capGrad;
  ctx.fill();
  ctx.lineWidth = 4.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - 22, 23);
  ctx.lineTo(cx + 12, 23);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255, 240, 225, 0.78)';
  ctx.stroke();

  return canvas;
}

function drawPickupOrnament(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(120, 142);
  const cx = 60;
  const cy = 84;
  const r = 42;

  drawOrnamentCap(ctx, cx, cy - r - 3, 0, '#fff4bd', '#f2bd49', '#a66b18');

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(cx - 14, cy - 16, 6, cx, cy, r + 4);
  grad.addColorStop(0, '#6be09a');
  grad.addColorStop(0.55, '#26945d');
  grad.addColorStop(1, '#125238');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#ffd566';
  ctx.fillRect(cx - r - 2, cy - 10, r * 2 + 4, 20);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy - 10);
  ctx.lineTo(cx + r, cy - 10);
  ctx.moveTo(cx - r, cy + 10);
  ctx.lineTo(cx + r, cy + 10);
  ctx.stroke();

  for (const dx of [-24, 0, 24]) {
    ctx.beginPath();
    ctx.arc(cx + dx, cy, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#e0353b';
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(cx - 16, cy - 18, 9, 14, 0.55, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(245, 255, 248, 0.65)';
  ctx.fill();

  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  return canvas;
}

function drawStarPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  points = 5
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPickupJetpack(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(148, 168);
  const cx = 74;
  const cy = 66;

  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 66);
  halo.addColorStop(0, 'rgba(255, 232, 138, 0.65)');
  halo.addColorStop(0.55, 'rgba(255, 198, 72, 0.22)');
  halo.addColorStop(1, 'rgba(255, 198, 72, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 148, 168);

  const coilLines = [
    [cx - 16, 148, cx + 16, 148],
    [cx - 13, 136, cx + 13, 136],
    [cx - 10, 124, cx + 10, 124],
    [cx - 7, 112, cx + 7, 112],
  ];
  for (const [x1, y1, x2, y2] of coilLines) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 4.6;
    ctx.strokeStyle = '#ffd76b';
    ctx.stroke();
  }

  drawStarPath(ctx, cx, cy, 52, 23, 5);
  const starGrad = ctx.createLinearGradient(cx, cy - 50, cx, cy + 48);
  starGrad.addColorStop(0, '#fff7c2');
  starGrad.addColorStop(0.45, '#ffd452');
  starGrad.addColorStop(1, '#de8d18');
  ctx.fillStyle = starGrad;
  ctx.fill();
  ctx.lineWidth = 5.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  drawStarPath(ctx, cx, cy, 29, 13, 5);
  ctx.fillStyle = 'rgba(255, 250, 218, 0.68)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - 3, cy - 4, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  return canvas;
}

function drawParticleSnow(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(48, 48);
  const cx = 24;
  const cy = 24;
  ctx.strokeStyle = '#f2f9ff';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const ex = cx + Math.cos(ang) * 18;
    const ey = cy + Math.sin(ang) * 18;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    const bx = cx + Math.cos(ang) * 11;
    const by = cy + Math.sin(ang) * 11;
    for (const side of [-0.65, 0.65]) {
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ang + side) * 6, by + Math.sin(ang + side) * 6);
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  return canvas;
}

function drawParticleStar(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(48, 48);
  drawStarPath(ctx, 24, 24, 19, 8.5, 5);
  ctx.fillStyle = '#ffdb6e';
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(22, 21, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff9de';
  ctx.fill();
  return canvas;
}

function drawParticleGlint(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(64, 64);
  const cx = 32;
  const cy = 32;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
  glow.addColorStop(0, 'rgba(255, 244, 194, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 210, 102, 0.45)');
  glow.addColorStop(1, 'rgba(255, 210, 102, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);

  drawStarPath(ctx, cx, cy, 18, 4, 4);
  ctx.fillStyle = '#fff9df';
  ctx.fill();
  return canvas;
}

function drawParticleSplinter(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(48, 48);
  ctx.beginPath();
  ctx.moveTo(6, 22);
  ctx.lineTo(34, 10);
  ctx.lineTo(42, 26);
  ctx.lineTo(18, 38);
  ctx.closePath();
  const grad = ctx.createLinearGradient(8, 12, 38, 36);
  grad.addColorStop(0, '#eefaff');
  grad.addColorStop(0.55, '#89d4f7');
  grad.addColorStop(1, '#3d7eb0');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(14, 21);
  ctx.lineTo(31, 15);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  return canvas;
}

function createPaperTile(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(128, 128);
  let seed = 1337;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(rand() * 128);
    const y = Math.floor(rand() * 128);
    const light = rand() > 0.45;
    ctx.fillStyle = light ? 'rgba(255, 245, 220, 0.038)' : 'rgba(6, 12, 28, 0.042)';
    ctx.fillRect(x, y, rand() > 0.7 ? 2 : 1, 1);
  }
  return canvas;
}

export async function loadArtwork(): Promise<Artwork> {
  return {
    platforms: {
      standard: drawPlatformStandard(),
      disappearing: drawPlatformDisappearing(),
      moving: drawPlatformMoving(),
      fragile: drawPlatformFragile(),
    },
    pickups: {
      spring: drawPickupSpring(),
      ornament: drawPickupOrnament(),
      jetpack: drawPickupJetpack(),
    },
    particles: {
      snow: drawParticleSnow(),
      star: drawParticleStar(),
      glint: drawParticleGlint(),
      splinter: drawParticleSplinter(),
    },
    paperTile: createPaperTile(),
  };
}
