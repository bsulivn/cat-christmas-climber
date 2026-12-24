import { CAT_PROFILES, type CatProfile } from '../game/constants';
import type { CatId, Player } from '../game/types';
import { crayonStar } from './crayon';

export function getCatProfile(catId: CatId): CatProfile {
  return CAT_PROFILES.find((c) => c.id === catId) ?? CAT_PROFILES[0];
}

/**
 * Draws the player cat in hand-drawn crayon style at (x, feetY).
 */
export function drawCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  feetY: number,
  player: Pick<
    Player,
    'catId' | 'facing' | 'pose' | 'squash' | 'tailPhase' | 'jetpackTimer'
  >,
  scale = 1
): void {
  const profile = getCatProfile(player.catId);
  const sx = (1 + player.squash * 0.45) * scale;
  const sy = (1 - player.squash * 0.45) * scale;

  ctx.save();
  ctx.translate(x, feetY);
  ctx.scale(player.facing * sx, sy);

  // Warm cream-gold outer rim glow so Ollie & all cats pop crisply against dark pine
  ctx.shadowColor = 'rgba(255, 236, 178, 0.72)';
  ctx.shadowBlur = 9;

  // Star-topper jetpack behind cat when active
  if (player.jetpackTimer > 0) {
    drawJetpackPack(ctx, player.tailPhase);
  }

  // Animated curling tail
  const tailWag = Math.sin(player.tailPhase) * 5;
  ctx.save();
  ctx.strokeStyle = profile.furPrimary;
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -13);
  ctx.bezierCurveTo(-24, -14 + tailWag, -27, -30 + tailWag, -18, -33 + tailWag * 0.7);
  ctx.stroke();
  ctx.strokeStyle = profile.id === 'ollie' || profile.id === 'tuxedo' ? '#f5e6be' : '#261e1a';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Back paws / legs
  const legStretch = player.pose === 'jump' || player.pose === 'boost' ? 3 : -2;
  drawPaw(ctx, -9, -4 + legStretch, profile);
  drawPaw(ctx, 9, -4 + legStretch, profile);

  // Chubby hand-drawn body
  ctx.save();
  ctx.fillStyle = profile.furPrimary;
  ctx.beginPath();
  ctx.ellipse(0, -18, 15, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cat-specific coat markings on body
  if (profile.id === 'tuxedo') {
    ctx.fillStyle = profile.furSecondary;
    ctx.beginPath();
    ctx.ellipse(3, -17, 7.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.id === 'calico') {
    ctx.fillStyle = profile.furSecondary;
    ctx.beginPath();
    ctx.ellipse(-6, -20, 7, 6, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = profile.furAccent;
    ctx.beginPath();
    ctx.ellipse(7, -14, 5.5, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.id === 'ginger') {
    ctx.strokeStyle = profile.furSecondary;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, -21);
    ctx.lineTo(-4, -19);
    ctx.moveTo(-11, -15);
    ctx.lineTo(-4, -14);
    ctx.stroke();
  }

  // Crayon outline on body (warm cream rim on dark cats for midnight pine readability)
  const rimStroke =
    profile.id === 'ollie' || profile.id === 'tuxedo' ? '#f5e6be' : '#2a221d';
  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(0, -18, 15, 14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Festive collar + gold bell
  ctx.save();
  ctx.strokeStyle = profile.collarColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -26);
  ctx.quadraticCurveTo(0, -22, 10, -26);
  ctx.stroke();
  ctx.fillStyle = '#f5c43d';
  ctx.strokeStyle = '#6b4d16';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(3, -22, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Head
  const headY = -36;
  const earWiggle = Math.sin(player.tailPhase * 0.7) * 1.2;

  // Ears
  drawEar(ctx, -10, headY - 8, -14, headY - 22 + earWiggle, -2, headY - 12, profile);
  drawEar(ctx, 10, headY - 8, 14, headY - 22 - earWiggle, 2, headY - 12, profile);

  // Head circle
  ctx.fillStyle = profile.furPrimary;
  ctx.beginPath();
  ctx.ellipse(0, headY, 14.5, 12.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head markings
  if (profile.id === 'calico') {
    ctx.fillStyle = profile.furSecondary;
    ctx.beginPath();
    ctx.arc(-7, headY - 4, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = profile.furAccent;
    ctx.beginPath();
    ctx.arc(8, headY - 5, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (profile.id === 'ginger') {
    ctx.strokeStyle = profile.furSecondary;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-3, headY - 10);
    ctx.lineTo(-2, headY - 6);
    ctx.moveTo(1, headY - 11);
    ctx.lineTo(1, headY - 6);
    ctx.moveTo(5, headY - 10);
    ctx.lineTo(4, headY - 6);
    ctx.stroke();
  } else if (profile.id === 'tuxedo') {
    ctx.fillStyle = profile.furSecondary;
    ctx.beginPath();
    ctx.ellipse(2, headY + 5, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head outline
  const headRim =
    profile.id === 'ollie' || profile.id === 'tuxedo' ? '#f5e6be' : '#2a221d';
  ctx.strokeStyle = headRim;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.ellipse(0, headY, 14.5, 12.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Expressive eyes
  const eyeY = player.pose === 'fall' ? headY - 1 : headY - 2;
  drawEye(ctx, -4.5, eyeY, profile.eyeColor, player.pose);
  drawEye(ctx, 6.5, eyeY, profile.eyeColor, player.pose);

  // Tiny nose + mouth
  ctx.fillStyle = profile.noseColor;
  ctx.beginPath();
  ctx.moveTo(1, headY + 2);
  ctx.lineTo(-1.5, headY + 4.5);
  ctx.lineTo(3.5, headY + 4.5);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = profile.id === 'ollie' ? '#686575' : '#3a2f2f';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (player.pose === 'boost') {
    ctx.arc(1, headY + 6.5, 2.6, 0, Math.PI);
  } else {
    ctx.moveTo(-2, headY + 6.2);
    ctx.quadraticCurveTo(1, headY + 8, 4, headY + 6.2);
  }
  ctx.stroke();

  // Whiskers
  ctx.strokeStyle = profile.id === 'ollie' ? 'rgba(220,220,235,0.65)' : 'rgba(45,40,45,0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-10, headY + 2);
  ctx.lineTo(-18, headY + 1);
  ctx.moveTo(-10, headY + 5);
  ctx.lineTo(-17, headY + 6.5);
  ctx.moveTo(11, headY + 2);
  ctx.lineTo(19, headY + 1);
  ctx.moveTo(11, headY + 5);
  ctx.lineTo(18, headY + 6.5);
  ctx.stroke();

  // Cute tilted Santa hat on top!
  drawSantaHat(ctx, 0, headY - 11);

  ctx.restore();
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  profile: CatProfile
): void {
  ctx.fillStyle = profile.furPrimary;
  ctx.strokeStyle =
    profile.id === 'ollie' || profile.id === 'tuxedo' ? '#f5e6be' : '#2a221d';
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner ear pink
  ctx.fillStyle = 'rgba(232, 139, 156, 0.65)';
  ctx.beginPath();
  ctx.moveTo((x1 + x3) / 2, (y1 + y3) / 2);
  ctx.lineTo((x2 * 2 + x1 + x3) / 4, (y2 * 2 + y1 + y3) / 4);
  ctx.lineTo(x3 * 0.7 + x1 * 0.3, y3 * 0.7 + y1 * 0.3);
  ctx.closePath();
  ctx.fill();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  pose: Player['pose']
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, 3.6, pose === 'fall' ? 4.1 : 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#111116';
  ctx.beginPath();
  ctx.ellipse(x + 0.6, y, 1.7, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eye glint
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x - 0.8, y - 1.1, 1.0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  profile: CatProfile
): void {
  ctx.fillStyle = profile.id === 'tuxedo' ? profile.furSecondary : profile.furPrimary;
  ctx.strokeStyle = '#1d1c22';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawSantaHat(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Red hat cone
  ctx.fillStyle = '#d93838';
  ctx.strokeStyle = '#6b1919';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, 1);
  ctx.quadraticCurveTo(-2, -16, 11, -11);
  ctx.quadraticCurveTo(6, -3, 10, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White fluffy trim
  ctx.fillStyle = '#fffdf8';
  ctx.strokeStyle = '#8b8378';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-11.5, -2, 23, 5.5, 3);
  ctx.fill();
  ctx.stroke();

  // Pom-pom
  ctx.beginPath();
  ctx.arc(12, -10.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawJetpackPack(ctx: CanvasRenderingContext2D, phase: number): void {
  ctx.save();
  // Star booster strapped behind cat
  crayonStar(ctx, -14, -22, 10, 4.8, '#f5c43d', '#8c6210', Math.sin(phase) * 0.25);

  // Flame cone
  const flameH = 14 + Math.sin(phase * 3) * 4;
  ctx.fillStyle = '#ff7b3b';
  ctx.beginPath();
  ctx.moveTo(-19, -12);
  ctx.lineTo(-14, -12 + flameH);
  ctx.lineTo(-9, -12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Renders a static portrait of a cat onto a small preview canvas (for title screen selector).
 */
export function renderCatAvatar(canvas: HTMLCanvasElement, catId: CatId): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = 68;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  drawCat(
    ctx,
    size / 2,
    size - 6,
    {
      catId,
      facing: 1,
      pose: 'jump',
      squash: 0,
      tailPhase: 0.6,
      jetpackTimer: 0,
    },
    0.96
  );
}
