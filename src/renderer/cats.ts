import { WORLD_WIDTH } from '../game/constants';
import { clamp, lerp, lerpWrapped, smoothstep } from '../game/motion';
import type { CatId, Player } from '../game/types';
import type { Sprites } from './art';

type Pose = Player['pose'];
type Coat = Record<Pose, HTMLImageElement | HTMLCanvasElement>;
type Coats = Record<CatId, Coat>;

// Masks in cropped sprite coordinates. The eye, collar, hat, whisker and
// harness pigments are preserved separately by the colour test below.
const markings = {
  jump: {
    bib: 'M241 222 Q285 245 302 216 Q298 284 250 318 Q214 288 241 222Z M225 183 Q250 167 265 134 Q291 164 312 159 Q290 224 225 183Z',
    socks: [[127,377],[329,331],[119,197],[369,180]],
    patches: [[199,119,66],[170,276,54],[57,282,53],[335,322,44]],
    dark: [[314,85,58],[293,286,45],[114,193,35],[164,344,38]],
    stripes: 'M212 76 L243 102 L231 70 M245 68 L263 100 L264 61 M278 62 L277 93 L297 62 M165 148 L202 160 L166 164 M173 170 L210 174 L185 186 M48 219 L42 268 L61 266 M78 246 L64 285 L85 287',
  },
  fall: {
    bib: 'M161 291 Q207 325 266 300 L204 360Z M189 275 Q240 284 255 242 Q277 274 313 263 Q281 325 189 275Z',
    socks: [[26,304],[97,312],[177,395],[250,382]],
    patches: [[179,201,59],[66,189,65],[46,31,48],[245,368,34]],
    dark: [[295,203,57],[129,245,48],[19,303,30],[176,390,33]],
    stripes: 'M192 168 L219 210 L214 165 M229 164 L241 207 L252 166 M263 168 L258 206 L284 177 M153 238 L192 251 L157 251 M165 258 L199 266 L174 272 M26 59 L93 44 L91 62 M23 93 L85 78 L90 97',
  },
  boost: {
    bib: 'M231 207 Q277 220 310 197 Q293 268 212 284Z M265 159 Q301 155 315 127 Q337 151 358 139 Q325 196 265 159Z',
    socks: [[117,372],[199,366],[273,250],[408,171]],
    patches: [[220,113,66],[154,290,58],[30,226,36],[266,237,32]],
    dark: [[363,78,60],[216,308,48],[399,164,40],[116,374,36]],
    stripes: 'M253 70 L284 93 L272 65 M286 61 L303 90 L304 60 M315 60 L319 83 L335 55 M206 136 L245 144 L205 151 M220 159 L254 160 L232 173',
  },
};

function tint(source: HTMLImageElement, pose: Pose, id: Exclude<CatId, 'ollie'>) {
  const canvas = document.createElement('canvas');
  const w = canvas.width = source.width;
  const h = canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, w, h);
  const { bib, socks, patches, dark } = markings[pose];

  // Red marks ginger fur, white marks cream and black retains Ollie's ink.
  function circles(spots: number[][], colour: string) {
    ctx.fillStyle = colour;
    for (const [x, y, radius = 28] of spots) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = id === 'calico' ? 'white' : 'black';
  ctx.fillRect(0, 0, w, h);
  if (id === 'ginger') {
    // Solid orange coat (no stripes, socks, or white bib)
    ctx.fillStyle = 'red';
    ctx.fillRect(0, 0, w, h);
  } else {
    if (id === 'calico') {
      circles(patches, 'red');
      circles(dark, 'black');
    }
    circles(socks, 'white');
    ctx.fillStyle = 'white';
    ctx.fill(new Path2D(bib));
  }
  // Feather the markings before applying the original grain and outlines.
  ctx.filter = 'blur(2px)';
  ctx.drawImage(canvas, 0, 0);
  const mask = ctx.getImageData(0, 0, w, h).data;
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    if (!pixels[i + 3] || !mask[i] || g < 24 || g > 145) continue;
    // Ramp through charcoal midtones, keeping the black pencil contours.
    const fur = Math.min(1, (g - 24) / 21, (145 - g) / 32, (38 - Math.abs(r - g)) / 16,
      (32 - Math.abs(g - b)) / 16);
    if (fur <= 0) continue;
    const ginger = (mask[i] - mask[i + 1]) / 255 * fur;
    const cream = mask[i + 1] / 255 * fur;
    pixels[i] += 153 * ginger + 162 * cream;
    pixels[i + 1] += 65 * ginger + 160 * cream;
    pixels[i + 2] += 3 * ginger + 148 * cream;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export function createCoats(sprites: Sprites): Coats {
  const ollie = {
    jump: sprites['ollie-jump'], fall: sprites['ollie-fall'], boost: sprites['ollie-boost'],
  };
  const variant = (id: Exclude<CatId, 'ollie'>) => ({
    jump: tint(ollie.jump, 'jump', id),
    fall: tint(ollie.fall, 'fall', id),
    boost: tint(ollie.boost, 'boost', id),
  });
  return { ollie, ginger: variant('ginger'), tuxedo: variant('tuxedo'), calico: variant('calico') };
}

const POSE_METRICS: Record<Pose, { pivot: number; height: number }> = {
  jump: { pivot: 0.58, height: 137 },
  fall: { pivot: 0.57, height: 121 },
  boost: { pivot: 0.44, height: 137 },
};

function drawPoseSprite(
  ctx: CanvasRenderingContext2D,
  coat: Coat,
  pose: Pose,
  alpha: number,
  heightOverride?: number
) {
  if (alpha <= 0.01) return;
  const sprite = coat[pose];
  const { pivot, height: baseHeight } = POSE_METRICS[pose];
  const height = heightOverride ?? baseHeight;
  const width = (height * sprite.width) / sprite.height;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  ctx.drawImage(sprite, -width * pivot, -height, width, height);
  ctx.restore();
}

export function drawCat(
  ctx: CanvasRenderingContext2D,
  player: Player,
  coats: Coats,
  alpha = 1,
  time = 0
) {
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
  const scaleX = scaleXMag * signedFacing;

  const coat = coats[player.catId];
  // Smoothly align jump (137) and fall (121) heights during the brief apex crossfade
  const airHeight = lerp(POSE_METRICS.jump.height, POSE_METRICS.fall.height, fallBlend);
  const maxWidth = 155 * scaleXMag;

  for (const cx of [x, x - WORLD_WIDTH, x + WORLD_WIDTH]) {
    if (cx < -maxWidth || cx > WORLD_WIDTH + maxWidth) continue;
    ctx.save();
    ctx.translate(cx, y + 2);
    // Rotate around the cat's center of mass in world space before horizontal flip
    ctx.translate(0, -52);
    ctx.rotate(tilt);
    ctx.translate(0, 52);
    ctx.scale(scaleX, scaleY);

    // Warm festive halo that gently swells and pulses during Star Boost
    const boostPulse = boostBlend > 0.01 ? 1 + Math.sin(time * 14) * 0.08 * boostBlend : 1;
    const haloHeight = lerp(airHeight, POSE_METRICS.boost.height, boostBlend);
    const haloRadius = haloHeight * (0.65 + boostBlend * 0.22) * boostPulse;
    const halo = ctx.createRadialGradient(
      0,
      -haloHeight / 2,
      10,
      0,
      -haloHeight / 2,
      haloRadius
    );
    halo.addColorStop(0, boostBlend > 0.05 ? '#ffd466b0' : '#ffc65780');
    halo.addColorStop(1, '#ffda7400');
    ctx.fillStyle = halo;
    ctx.fillRect(-haloHeight * 1.1, -haloHeight * 1.3, haloHeight * 2.2, haloHeight * 1.6);

    // Solid-preserving pose crossfade: avoids translucent washout at transition midpoints
    if (boostBlend >= 0.985) {
      drawPoseSprite(ctx, coat, 'boost', 1);
    } else {
      const airAlpha = boostBlend > 0.015 ? clamp((1 - boostBlend) * 1.4, 0, 1) : 1;
      if (fallBlend <= 0.015) {
        drawPoseSprite(ctx, coat, 'jump', airAlpha);
      } else if (fallBlend >= 0.985) {
        drawPoseSprite(ctx, coat, 'fall', airAlpha);
      } else {
        const jumpAlpha = clamp((1 - fallBlend) * 1.45, 0, 1) * airAlpha;
        const fallAlpha = smoothstep(0, 0.85, fallBlend) * airAlpha;
        drawPoseSprite(ctx, coat, 'jump', jumpAlpha, lerp(POSE_METRICS.jump.height, airHeight, 0.45));
        drawPoseSprite(ctx, coat, 'fall', fallAlpha, lerp(POSE_METRICS.fall.height, airHeight, 0.45));
      }

      if (boostBlend > 0.015) {
        const boostAlpha = smoothstep(0, 0.85, boostBlend);
        drawPoseSprite(ctx, coat, 'boost', boostAlpha);
      }
    }

    ctx.restore();
  }
}
