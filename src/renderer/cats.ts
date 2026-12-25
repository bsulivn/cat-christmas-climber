import { WORLD_WIDTH } from '../game/constants';
import { clamp, lerp, lerpWrapped } from '../game/motion';
import type { CatId, Player } from '../game/types';
import { CREAM, GOLD, GOLD_DEEP, INK } from './art';

interface CatVisualSpec {
  fur: string;
  furLight: string;
  furShadow: string;
  innerEar: string;
  nose: string;
  eye: string;
  eyeTop: string;
  collar: string;
  collarShadow: string;
  whisker: string;
  cheekBlush: string;
  chubby: number; // subtle silhouette personality modifier
  bowTie: boolean;
}

const CAT_SPECS: Record<CatId, CatVisualSpec> = {
  ollie: {
    fur: '#262434',
    furLight: '#3f3c56',
    furShadow: '#181623',
    innerEar: '#e88b9c',
    nose: '#f094a7',
    eye: '#ffcb47',
    eyeTop: '#ffe88a',
    collar: '#d93838',
    collarShadow: '#9e1c22',
    whisker: 'rgba(248, 240, 224, 0.85)',
    cheekBlush: 'rgba(240, 126, 146, 0.28)',
    chubby: 1.0,
    bowTie: false,
  },
  ginger: {
    // Lil' Son: completely solid orange (zero stripes, zero white socks/bib)
    fur: '#e88635',
    furLight: '#f8ae5e',
    furShadow: '#c25e18',
    innerEar: '#f0a092',
    nose: '#d9716e',
    eye: '#5fd165',
    eyeTop: '#9ff09d',
    collar: '#2a7d4f',
    collarShadow: '#195234',
    whisker: 'rgba(255, 244, 214, 0.88)',
    cheekBlush: 'rgba(224, 86, 62, 0.25)',
    chubby: 1.08,
    bowTie: false,
  },
  tuxedo: {
    // Mia: dapper black tuxedo with crisp white bib, muzzle, mittens & tail tip
    fur: '#242736',
    furLight: '#3c4159',
    furShadow: '#161824',
    innerEar: '#eba0b0',
    nose: '#f095a8',
    eye: '#6cc5f7',
    eyeTop: '#b0e4ff',
    collar: '#d63333',
    collarShadow: '#991b22',
    whisker: 'rgba(255, 250, 240, 0.9)',
    cheekBlush: 'rgba(242, 134, 154, 0.34)',
    chubby: 0.96,
    bowTie: true,
  },
  calico: {
    // Miss Meow: warm cream base with crisp orange & charcoal patches
    fur: '#faf3e2',
    furLight: '#fffbf0',
    furShadow: '#e0d2b6',
    innerEar: '#f29dac',
    nose: '#ed8fa1',
    eye: '#f2b33d',
    eyeTop: '#ffe085',
    collar: '#3b82c4',
    collarShadow: '#22568a',
    whisker: 'rgba(62, 48, 68, 0.6)',
    cheekBlush: 'rgba(242, 126, 132, 0.34)',
    chubby: 1.02,
    bowTie: false,
  },
};

const CALICO_ORANGE = '#e67e32';
const CALICO_CHARCOAL = '#2f2c3a';
const TUXEDO_WHITE = '#faf6ec';
const TUXEDO_WHITE_SHADOW = '#dfd7c5';

interface PoseParams {
  pose: Player['pose'];
  vy: number;
  tailPhase: number;
  time: number;
  catId: CatId;
  fallBlend?: number;
  boostBlend?: number;
  portrait?: boolean;
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  thickness: number,
  fill: string,
  pawFill: string,
  showPad: boolean,
  padColor: string
) {
  ctx.save();
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  // Capsule limb shape
  const r = thickness / 2;
  ctx.beginPath();
  ctx.roundRect(-r * 0.4, -r, len + r * 0.9, thickness, r);
  ctx.fillStyle = fill;
  ctx.fill();

  // Optional distinct paw mitten/tip
  if (pawFill !== fill) {
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.arc(len, 0, r * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = pawFill;
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.roundRect(-r * 0.4, -r, len + r * 0.9, thickness, r);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Cute tiny pink paw pad when paw is opened outward
  if (showPad) {
    ctx.fillStyle = padColor;
    ctx.beginPath();
    ctx.arc(len - 0.5, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    for (const dy of [-2.4, 0, 2.4]) {
      ctx.beginPath();
      ctx.arc(len + 2.4, dy, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawStarJetpack(ctx: CanvasRenderingContext2D, time: number) {
  ctx.save();
  ctx.translate(-14, -36);
  ctx.rotate(-0.18);

  // Flickering twin golden-orange rocket plumes
  const flicker = 0.85 + 0.25 * Math.sin(time * 42);
  ctx.beginPath();
  ctx.moveTo(-7, 10);
  ctx.quadraticCurveTo(-13, 24 + 10 * flicker, -2, 34 + 14 * flicker);
  ctx.quadraticCurveTo(6, 22 + 8 * flicker, 5, 10);
  ctx.closePath();
  ctx.fillStyle = '#ff9138';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-4, 11);
  ctx.quadraticCurveTo(-7, 20 + 6 * flicker, -1, 26 + 9 * flicker);
  ctx.quadraticCurveTo(3, 19 + 5 * flicker, 2, 11);
  ctx.closePath();
  ctx.fillStyle = '#fff3a8';
  ctx.fill();

  // Star-pack golden cylinder & 5-point star badge
  ctx.beginPath();
  ctx.roundRect(-9, -12, 16, 23, 7);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-6, -9, 5, 16, 2.5);
  ctx.fillStyle = '#fff5cc';
  ctx.fill();

  // Crimson nozzle rim
  ctx.beginPath();
  ctx.roundRect(-9, 7, 16, 5, 2.5);
  ctx.fillStyle = '#d93838';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.restore();
}

function drawTail(ctx: CanvasRenderingContext2D, spec: CatVisualSpec, p: PoseParams) {
  const { catId, pose, tailPhase, vy } = p;
  const sway = Math.sin(tailPhase) * (pose === 'boost' ? 5 : 8);
  const lift = pose === 'fall' ? -14 : pose === 'boost' ? 14 : -4 + Math.max(-8, Math.min(8, vy * 0.015));

  const startX = -14 * spec.chubby;
  const startY = -20;
  const cp1x = -29;
  const cp1y = -18 + lift * 0.3 + sway * 0.3;
  const cp2x = -38;
  const cp2y = -34 + lift + sway * 0.6;
  const endX = -32 + Math.cos(tailPhase * 0.8) * 4;
  const endY = -43 + lift + sway;

  ctx.save();
  ctx.lineCap = 'round';

  // Outer ink stroke
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
  ctx.lineWidth = catId === 'ginger' ? 13.5 : 11.8;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Main fur fill stroke
  ctx.lineWidth = catId === 'ginger' ? 8.4 : 6.8;
  ctx.strokeStyle = spec.fur;
  ctx.stroke();

  // Top highlight along tail curve
  ctx.beginPath();
  ctx.moveTo(startX, startY - 1.2);
  ctx.bezierCurveTo(cp1x, cp1y - 1.2, cp2x, cp2y - 1.2, endX, endY - 1.2);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = spec.furLight;
  ctx.stroke();

  // Coat-specific tail tips / calico patches
  if (catId === 'tuxedo') {
    ctx.beginPath();
    ctx.arc(endX, endY, 4.1, 0, Math.PI * 2);
    ctx.fillStyle = TUXEDO_WHITE;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  } else if (catId === 'calico') {
    // Distinct orange middle segment & charcoal tip neatly aligned on the cream tail
    const mx = 0.125 * startX + 0.375 * cp1x + 0.375 * cp2x + 0.125 * endX;
    const my = 0.125 * startY + 0.375 * cp1y + 0.375 * cp2y + 0.125 * endY;
    ctx.beginPath();
    ctx.arc(mx, my, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_ORANGE;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(endX, endY, 3.8, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_CHARCOAL;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  ctx.restore();
}

function drawTorso(ctx: CanvasRenderingContext2D, spec: CatVisualSpec, catId: CatId) {
  const rx = 18 * spec.chubby;
  const ry = 20;
  const cy = -30;

  const torso = new Path2D();
  torso.moveTo(0, cy - ry);
  torso.bezierCurveTo(rx * 1.05, cy - ry, rx * 1.12, cy + ry * 0.85, 0, cy + ry);
  torso.bezierCurveTo(-rx * 1.12, cy + ry * 0.85, -rx * 1.05, cy - ry, 0, cy - ry);
  torso.closePath();

  ctx.save();
  // Base torso coat
  ctx.fillStyle = spec.fur;
  ctx.fill(torso);

  // Clipped interior markings & cel-shading
  ctx.save();
  ctx.clip(torso);

  // Subtle top-left rim highlight
  ctx.beginPath();
  ctx.ellipse(-rx * 0.38, cy - 6, rx * 0.55, ry * 0.72, 0.2, 0, Math.PI * 2);
  ctx.fillStyle = spec.furLight;
  ctx.globalAlpha = 0.52;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Lower right shadow crescent
  ctx.beginPath();
  ctx.ellipse(rx * 0.35, cy + ry * 0.68, rx * 1.05, ry * 0.56, -0.18, 0, Math.PI * 2);
  ctx.fillStyle = spec.furShadow;
  ctx.globalAlpha = 0.42;
  ctx.fill();
  ctx.globalAlpha = 1;

  if (catId === 'tuxedo') {
    // Crisp white tuxedo bib & tummy triangle
    ctx.beginPath();
    ctx.moveTo(-7, cy - ry + 2);
    ctx.quadraticCurveTo(3, cy - 12, 13, cy - ry + 4);
    ctx.quadraticCurveTo(15, cy + 4, 3, cy + 12);
    ctx.quadraticCurveTo(-9, cy + 5, -7, cy - ry + 2);
    ctx.closePath();
    ctx.fillStyle = TUXEDO_WHITE;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = TUXEDO_WHITE_SHADOW;
    ctx.stroke();
  } else if (catId === 'calico') {
    // Distinct orange shoulder patch & charcoal hip patch
    ctx.beginPath();
    ctx.ellipse(-11, cy - 7, 13, 12, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_ORANGE;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(10, cy + 8, 12, 11, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_CHARCOAL;
    ctx.fill();
  }
  // Note: Lil' Son ('ginger') intentionally has ZERO stripes, ZERO white bib!

  ctx.restore();

  // Crisp outer ink outline using the exact torso Path2D
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = INK;
  ctx.stroke(torso);
  ctx.restore();
}

function drawCollarAndBell(ctx: CanvasRenderingContext2D, spec: CatVisualSpec) {
  ctx.save();
  // Curved collar band around neck
  ctx.beginPath();
  ctx.moveTo(-14, -47);
  ctx.quadraticCurveTo(2, -41, 16, -47);
  ctx.lineWidth = 7.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.lineWidth = 4.2;
  ctx.strokeStyle = spec.collar;
  ctx.stroke();

  // Optional dapper bow-tie wings for Mia
  if (spec.bowTie) {
    ctx.fillStyle = spec.collar;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    // Left bow wing
    ctx.beginPath();
    ctx.moveTo(4, -42);
    ctx.lineTo(-5, -46);
    ctx.lineTo(-4, -37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right bow wing
    ctx.beginPath();
    ctx.moveTo(6, -42);
    ctx.lineTo(15, -46);
    ctx.lineTo(14, -37);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Gleaming gold bell dangling below center of collar
  const bx = 5;
  const by = -39.5;
  ctx.beginPath();
  ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
  const bellGrad = ctx.createRadialGradient(bx - 1.6, by - 1.8, 0.8, bx, by, 5.5);
  bellGrad.addColorStop(0, '#fff7cc');
  bellGrad.addColorStop(0.55, GOLD);
  bellGrad.addColorStop(1, GOLD_DEEP);
  ctx.fillStyle = bellGrad;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Bell keyhole slit
  ctx.beginPath();
  ctx.moveTo(bx - 2.4, by + 1.5);
  ctx.lineTo(bx + 2.4, by + 1.5);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(bx, by + 1.5, 1.3, 0, Math.PI * 2);
  ctx.fillStyle = INK;
  ctx.fill();

  ctx.restore();
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tilt: number,
  outerColor: string,
  innerColor: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  ctx.beginPath();
  ctx.moveTo(-8, 4);
  ctx.quadraticCurveTo(-7, -11, 0, -15);
  ctx.quadraticCurveTo(7, -11, 8, 4);
  ctx.closePath();
  ctx.fillStyle = outerColor;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Soft pink inner ear
  ctx.beginPath();
  ctx.moveTo(-4.4, 2);
  ctx.quadraticCurveTo(-3.5, -6.5, 0, -9.5);
  ctx.quadraticCurveTo(3.5, -6.5, 4.4, 2);
  ctx.closePath();
  ctx.fillStyle = innerColor;
  ctx.fill();

  ctx.restore();
}

function drawHeadAndFace(ctx: CanvasRenderingContext2D, spec: CatVisualSpec, p: PoseParams) {
  const { catId, pose, vy, time } = p;
  const cx = 2.5;
  const cy = -64;
  const rx = 22.5 * (catId === 'ginger' ? 1.05 : 1);
  const ry = 18.8;

  // Dynamic subtle ear pitch reacting to vertical velocity
  const earBack = pose === 'boost' ? -0.2 : Math.max(-0.18, Math.min(0.18, vy * 0.00025));

  // Back/left ear & front/right ear
  const leftEarColor = catId === 'calico' ? CALICO_ORANGE : spec.fur;
  const rightEarColor = catId === 'calico' ? CALICO_CHARCOAL : spec.fur;
  drawEar(ctx, cx - 14.5, cy - 12, -0.34 + earBack, leftEarColor, spec.innerEar);
  drawEar(ctx, cx + 14.5, cy - 12, 0.34 - earBack * 0.6, rightEarColor, spec.innerEar);

  // Head silhouette with subtle fluffy cheek tufts (using Path2D so clip & stroke match identically)
  const head = new Path2D();
  head.moveTo(cx, cy - ry);
  head.bezierCurveTo(cx + rx * 0.9, cy - ry, cx + rx * 1.12, cy - 4, cx + rx * 1.04, cy + 5);
  head.quadraticCurveTo(cx + rx * 0.92, cy + ry * 0.96, cx, cy + ry);
  head.quadraticCurveTo(cx - rx * 0.92, cy + ry * 0.96, cx - rx * 1.04, cy + 5);
  head.bezierCurveTo(cx - rx * 1.12, cy - 4, cx - rx * 0.9, cy - ry, cx, cy - ry);
  head.closePath();

  ctx.save();
  ctx.fillStyle = spec.fur;
  ctx.fill(head);

  // Clipped head markings & cel-shading
  ctx.save();
  ctx.clip(head);

  // Soft moonlight crown highlight
  ctx.beginPath();
  ctx.ellipse(cx - 5, cy - 9, rx * 0.68, ry * 0.45, -0.15, 0, Math.PI * 2);
  ctx.fillStyle = spec.furLight;
  ctx.globalAlpha = 0.52;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Subtle underside chin shadow
  ctx.beginPath();
  ctx.ellipse(cx + 2, cy + ry + 3, rx * 0.95, ry * 0.44, 0, 0, Math.PI * 2);
  ctx.fillStyle = spec.furShadow;
  ctx.globalAlpha = 0.34;
  ctx.fill();
  ctx.globalAlpha = 1;

  if (catId === 'tuxedo') {
    // Crisp white lower muzzle / tuxedo chin cheeks
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy + 1);
    ctx.bezierCurveTo(cx - 6, cy + 1, cx - 15, cy + 8, cx - 12, cy + ry + 3);
    ctx.lineTo(cx + rx + 2, cy + ry + 3);
    ctx.bezierCurveTo(cx + rx, cy + 7, cx + 14, cy + 1, cx + 4, cy + 1);
    ctx.closePath();
    ctx.fillStyle = TUXEDO_WHITE;
    ctx.fill();
  } else if (catId === 'calico') {
    // Left warm orange temple/ear patch
    ctx.beginPath();
    ctx.ellipse(cx - 14, cy - 8, 14, 13, 0.25, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_ORANGE;
    ctx.fill();
    // Right charcoal ear/eye patch
    ctx.beginPath();
    ctx.ellipse(cx + 15, cy - 7, 13, 12, -0.25, 0, Math.PI * 2);
    ctx.fillStyle = CALICO_CHARCOAL;
    ctx.fill();
  }

  ctx.restore();

  // Outer head ink outline using the exact head Path2D
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = INK;
  ctx.stroke(head);
  ctx.restore();

  // Cozy rosy cheek blushes
  ctx.fillStyle = spec.cheekBlush;
  ctx.beginPath();
  ctx.ellipse(cx - 9.5, cy + 5.5, 4.5, 2.6, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 14.5, cy + 5.5, 4.2, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes
  const eyeY = cy - 1;
  const eyes: Array<[number, number, number]> = [
    [cx - 4.8, eyeY, 5.4],
    [cx + 10.6, eyeY, 5.0],
  ];
  const surprised = pose === 'fall' && vy > 260;
  const boosting = pose === 'boost';

  for (const [ex, ey, er] of eyes) {
    const r = surprised ? er * 1.12 : er;
    // Iris with subtle gradient
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.92, r, 0, 0, Math.PI * 2);
    const eyeGrad = ctx.createLinearGradient(ex, ey - r, ex, ey + r);
    eyeGrad.addColorStop(0, spec.eyeTop);
    eyeGrad.addColorStop(1, spec.eye);
    ctx.fillStyle = eyeGrad;
    ctx.fill();
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = INK;
    ctx.stroke();

    // Pupil
    const prX = surprised ? r * 0.34 : r * 0.44;
    const prY = surprised ? r * 0.48 : r * 0.64;
    ctx.beginPath();
    ctx.ellipse(ex + 0.8, ey + (surprised ? 0.5 : 0), prX, prY, 0, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();

    // Big bright storybook catchlight + tiny lower sparkle
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.2, ey - 1.9, boosting ? 2.2 : 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 1.8, ey + 1.7, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute tiny triangular nose
  const nx = cx + 3.4;
  const ny = cy + 4.4;
  ctx.beginPath();
  ctx.moveTo(nx - 2.6, ny - 1.2);
  ctx.lineTo(nx + 2.6, ny - 1.2);
  ctx.lineTo(nx, ny + 2.1);
  ctx.closePath();
  ctx.fillStyle = spec.nose;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Expressive mouth reacting to jump / fall / boost
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  if (surprised) {
    // Surprised little "o"
    ctx.beginPath();
    ctx.ellipse(nx, ny + 5.2, 2.3, 2.7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e86f7c';
    ctx.fill();
    ctx.stroke();
  } else {
    // Joyful ":3" cat smile (with happy open grin on jump/boost)
    ctx.beginPath();
    ctx.moveTo(nx - 4.4, ny + 4.2);
    ctx.quadraticCurveTo(nx - 2, ny + 6.8, nx, ny + 3.8);
    ctx.quadraticCurveTo(nx + 2, ny + 6.8, nx + 4.4, ny + 4.2);
    ctx.stroke();

    if (pose === 'jump' || pose === 'boost') {
      ctx.beginPath();
      ctx.arc(nx, ny + 5.2, 2.6, 0, Math.PI);
      ctx.fillStyle = '#ee7987';
      ctx.fill();
      ctx.stroke();
    }
  }

  // Crisp whiskers
  ctx.strokeStyle = spec.whisker;
  ctx.lineWidth = 1.5;
  // Left whiskers
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy + 3.5);
  ctx.lineTo(cx - 27, cy + 1.5);
  ctx.moveTo(cx - 14, cy + 6.8);
  ctx.lineTo(cx - 26, cy + 8.5);
  // Right whiskers
  ctx.moveTo(cx + 18, cy + 3.2);
  ctx.lineTo(cx + 29, cy + 1.2);
  ctx.moveTo(cx + 18, cy + 6.4);
  ctx.lineTo(cx + 28, cy + 7.8);
  ctx.stroke();

  // Cozy Santa Hat perched jauntily on top of head!
  drawSantaHat(ctx, cx, cy - ry + 3, vy, time);
}

function drawSantaHat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vy: number,
  time: number
) {
  ctx.save();
  ctx.translate(x - 2, y);
  // Hat droop responds smoothly to vertical motion & gentle idle bob
  const droop = Math.max(-7, Math.min(9, -vy * 0.011)) + Math.sin(time * 5.2) * 1.4;

  // Unified hat cone + floppy tail
  ctx.beginPath();
  ctx.moveTo(13, 2);
  ctx.bezierCurveTo(10, -17, -6, -24, -19, -11);
  ctx.bezierCurveTo(-26, -4, -28, 3 + droop, -24, 5 + droop);
  ctx.bezierCurveTo(-20, 6 + droop, -17, -1 + droop * 0.3, -13, 2);
  ctx.closePath();

  const hatGrad = ctx.createLinearGradient(6, -20, -24, 6);
  hatGrad.addColorStop(0, '#ef4740');
  hatGrad.addColorStop(0.6, '#cf292e');
  hatGrad.addColorStop(1, '#941820');
  ctx.fillStyle = hatGrad;
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Soft highlight stripe on crown of hat
  ctx.beginPath();
  ctx.moveTo(6, -5);
  ctx.quadraticCurveTo(-2, -15, -13, -10);
  ctx.lineWidth = 2.8;
  ctx.strokeStyle = 'rgba(255, 185, 165, 0.52)';
  ctx.stroke();

  // Bouncy fluffy cream pom-pom at tip
  const px = -25.5;
  const py = 4.5 + droop;
  ctx.beginPath();
  ctx.arc(px, py, 5.6, 0, Math.PI * 2);
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = INK;
  ctx.stroke();

  // Fluffy scalloped cream brim
  ctx.beginPath();
  ctx.moveTo(-15, 2.5);
  ctx.bezierCurveTo(-15, -3.5, -8, -4.5, -4, -3);
  ctx.bezierCurveTo(1, -5.2, 8, -4.5, 12, -2);
  ctx.bezierCurveTo(16.5, -1, 17, 4.5, 13, 5.5);
  ctx.bezierCurveTo(6, 7.2, -7, 7, -14, 5.5);
  ctx.bezierCurveTo(-17, 5, -16.5, 3, -15, 2.5);
  ctx.closePath();
  ctx.fillStyle = CREAM;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();

  ctx.restore();
}

function renderCatFigure(ctx: CanvasRenderingContext2D, p: PoseParams) {
  const spec = CAT_SPECS[p.catId];
  const { catId, pose, vy, time } = p;
  const fallBlend = clamp(p.fallBlend ?? (pose === 'fall' ? 1 : 0), 0, 1);
  const boostBlend = clamp(p.boostBlend ?? (pose === 'boost' ? 1 : 0), 0, 1);

  // Determine per-limb paw color (Mia has 4 crisp white mittens; Miss Meow has charming calico paws; Lil' Son is 100% solid orange)
  const pawBackArm = catId === 'tuxedo' ? TUXEDO_WHITE : catId === 'calico' ? CALICO_ORANGE : spec.fur;
  const pawFrontArm = catId === 'tuxedo' ? TUXEDO_WHITE : catId === 'calico' ? CALICO_CHARCOAL : spec.fur;
  const pawBackLeg = catId === 'tuxedo' ? TUXEDO_WHITE : spec.fur;
  const pawFrontLeg = catId === 'tuxedo' ? TUXEDO_WHITE : catId === 'calico' ? CALICO_ORANGE : spec.fur;

  // Warm cozy golden starlight aura behind the cat that pulses smoothly during Star Boost
  if (!p.portrait) {
    const boostPulse = boostBlend > 0.01 ? 1 + Math.sin(time * 14) * 0.08 * boostBlend : 1;
    const auraR = lerp(46, 66, boostBlend) * boostPulse;
    const halo = ctx.createRadialGradient(0, -44, 6, 0, -44, auraR);
    const coreAlpha = lerp(0.36, 0.74, boostBlend);
    const midAlpha = lerp(0.12, 0.3, boostBlend);
    halo.addColorStop(0, `rgba(255, 224, 124, ${coreAlpha.toFixed(3)})`);
    halo.addColorStop(0.58, `rgba(255, 198, 82, ${midAlpha.toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 196, 74, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, -44, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 1. Star-Boost rocket pack behind torso (fades/scales in smoothly with boostBlend)
  if (boostBlend > 0.04) {
    ctx.save();
    ctx.globalAlpha *= clamp(boostBlend * 1.25, 0, 1);
    drawStarJetpack(ctx, time);
    ctx.restore();
  }

  // 2. Animated swishing tail
  drawTail(ctx, spec, p);

  // Smoothly interpolated articulated limb targets across jump -> fall -> boost
  const wobble = Math.sin(time * 9) * 1.5;
  const spread = Math.min(6, Math.max(0, vy * 0.008));
  const showOpenPads = boostBlend < 0.55;

  const lerpPt = (a: [number, number], b: [number, number], t: number): [number, number] => [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
  ];

  const jumpBackLeg: [number, number] = [-14, -4];
  const jumpFrontLeg: [number, number] = [14, -9];
  const jumpBackArm: [number, number] = [-25, -49];
  const jumpFrontArm: [number, number] = [27, -51];

  const fallBackLeg: [number, number] = [-16 - spread * 0.4, -5];
  const fallFrontLeg: [number, number] = [14 + spread * 0.4, -3];
  const fallBackArm: [number, number] = [-25 - spread * 0.5, -45 - spread * 0.5];
  const fallFrontArm: [number, number] = [27 + spread * 0.5, -44 - spread * 0.5];

  const boostBackLeg: [number, number] = [-12, -3 + wobble];
  const boostFrontLeg: [number, number] = [2, -1 - wobble];
  const boostBackArm: [number, number] = [-19, -29];
  const boostFrontArm: [number, number] = [24, -61];

  const backLegEnd = lerpPt(lerpPt(jumpBackLeg, fallBackLeg, fallBlend), boostBackLeg, boostBlend);
  const frontLegEnd = lerpPt(lerpPt(jumpFrontLeg, fallFrontLeg, fallBlend), boostFrontLeg, boostBlend);
  const backArmEnd = lerpPt(lerpPt(jumpBackArm, fallBackArm, fallBlend), boostBackArm, boostBlend);
  const frontArmEnd = lerpPt(lerpPt(jumpFrontArm, fallFrontArm, fallBlend), boostFrontArm, boostBlend);

  // 3. Back leg & back arm
  drawLimb(ctx, -9, -18, backLegEnd[0], backLegEnd[1], 10.5, spec.fur, pawBackLeg, false, spec.innerEar);
  drawLimb(ctx, -11, -39, backArmEnd[0], backArmEnd[1], 9.8, spec.fur, pawBackArm, showOpenPads, spec.innerEar);

  // 4. Torso
  drawTorso(ctx, spec, catId);

  // 5. Front leg & front arm
  drawLimb(ctx, 8, -18, frontLegEnd[0], frontLegEnd[1], 10.5, spec.fur, pawFrontLeg, false, spec.innerEar);
  drawLimb(ctx, 11, -39, frontArmEnd[0], frontArmEnd[1], 9.8, spec.fur, pawFrontArm, showOpenPads, spec.innerEar);

  // 6. Collar & gleaming gold bell
  drawCollarAndBell(ctx, spec);

  // 7. Expressive head, ears, face & Santa hat
  drawHeadAndFace(ctx, spec, p);
}

/**
 * Draws the live articulated cat in world coordinates with 120Hz render interpolation,
 * smooth horizontal turnaround, spring squash & stretch, velocity banking, and wrap-around.
 */
export function drawCat(
  ctx: CanvasRenderingContext2D,
  player: Player,
  alpha = 1,
  time = 0
): void {
  const x = lerpWrapped(player.prevX ?? player.x, player.x, alpha, WORLD_WIDTH);
  const y = lerp(player.prevY ?? player.y, player.y, alpha);
  const facingScale = lerp(
    player.prevFacingScale ?? player.facing,
    player.facingScale ?? player.facing,
    alpha
  );
  const tilt = lerp(player.prevTilt ?? 0, player.tilt ?? 0, alpha);
  const squash = lerp(player.prevSquash ?? player.squash, player.squash, alpha);

  const defaultFall = player.vy < 0 ? 0 : 1;
  const fallBlend = clamp(
    lerp(player.prevFallBlend ?? defaultFall, player.fallBlend ?? defaultFall, alpha),
    0,
    1
  );
  const defaultBoost = player.jetpackTimer > 0 ? 1 : 0;
  const boostBlend = clamp(
    lerp(player.prevBoostBlend ?? defaultBoost, player.boostBlend ?? defaultBoost, alpha),
    0,
    1
  );

  // Subtle vertical spring pop right at the midpoint of a horizontal turnaround
  const absFacing = Math.abs(facingScale);
  const turnPop = (1 - Math.min(1, absFacing)) * 0.045;
  const scaleY = clamp(1 - squash + turnPop, 0.72, 1.32);
  const scaleXMag = clamp(1 / Math.sqrt(scaleY), 0.78, 1.28);
  const signedFacing =
    absFacing < 0.06 ? (facingScale < 0 ? -0.06 : 0.06) : facingScale;

  const visualScale = 1.12;
  const scaleX = scaleXMag * signedFacing * visualScale;
  const finalScaleY = scaleY * visualScale;
  const extent = 76 * scaleXMag;

  const pose: Player['pose'] =
    boostBlend > 0.5 ? 'boost' : fallBlend > 0.5 ? 'fall' : 'jump';

  for (const cx of [x, x - WORLD_WIDTH, x + WORLD_WIDTH]) {
    if (cx < -extent || cx > WORLD_WIDTH + extent) continue;
    ctx.save();
    ctx.translate(cx, y + 2);
    // Rotate smoothly around the cat's center of mass in world space before horizontal flip
    ctx.translate(0, -48);
    ctx.rotate(tilt);
    ctx.translate(0, 48);
    ctx.scale(scaleX, finalScaleY);
    renderCatFigure(ctx, {
      pose,
      vy: player.vy,
      tailPhase: player.tailPhase,
      time,
      catId: player.catId,
      fallBlend,
      boostBlend,
    });
    ctx.restore();
  }
}

/**
 * Renders a crisp, centered HiDPI portrait of a cat for the title character selector cards.
 */
export function drawCatPortrait(canvas: HTMLCanvasElement, catId: CatId): void {
  const size = 180;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft moonlight medallion backdrop behind the cat
  const glow = ctx.createRadialGradient(size * 0.5, size * 0.52, 8, size * 0.5, size * 0.52, size * 0.46);
  glow.addColorStop(0, 'rgba(255, 224, 138, 0.24)');
  glow.addColorStop(1, 'rgba(255, 224, 138, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size * 0.54, size * 0.94);
  ctx.scale(1.66, 1.66);
  renderCatFigure(ctx, {
    pose: 'jump',
    vy: -240,
    tailPhase: 0.7,
    time: 0.4,
    catId,
    portrait: true,
  });
  ctx.restore();
}
