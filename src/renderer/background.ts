import { WORLD_WIDTH } from '../game/constants';
import type { Theme } from '../storage';
import type { Artwork } from './art';

// Centres of bulbs in the 756 × 1344 painting.
const midnightBulbs = [
  [275,62], [448,123], [530,179], [314,214], [408,262], [196,300],
  [459,335], [423,425], [229,460], [154,480], [374,487], [598,482],
  [257,561], [541,589], [644,647], [103,659], [328,697], [581,704],
  [83,811], [278,809], [401,870], [719,882], [605,935], [122,971],
  [241,999], [624,1056], [70,1165], [507,1166], [184,1220],
];

// Positions on the 941 × 1672 Snowy Morning background.
const snowyBulbs = [
  [349,77], [409,125], [562,151], [389,298], [512,337], [621,359],
  [288,573], [380,600], [468,609], [608,557], [194,593], [749,604],
  [323,705], [576,680], [723,677], [122,821], [282,903], [410,862],
  [57,1103], [150,1204], [255,1177], [648,1150], [895,1096],
  [89,1363], [423,1356], [627,1370], [775,1319], [852,1362],
  [228,1515], [390,1500], [666,1515], [563,1584],
];

export class PineBackground {
  private strip = document.createElement('canvas');
  private period: number;
  private overlap: number;
  private bulbs: number[][];

  constructor(private art: Artwork, private theme: Theme) {
    const pine = art.pine[theme];
    this.bulbs = theme === 'snowy' ? snowyBulbs : midnightBulbs;
    this.overlap = Math.round(pine.height * 144 / 1344);
    this.period = pine.height - this.overlap;
    this.strip.width = pine.width;
    this.strip.height = pine.height + this.period;
    const ctx = this.strip.getContext('2d')!;
    // Crossfade the two paintings once. The camera then samples one
    // continuous rectangle, avoiding subpixel seams between draw calls.
    ctx.drawImage(pine, 0, this.period);
    const fade = ctx.createLinearGradient(0, this.period, 0, pine.height);
    fade.addColorStop(0, 'transparent');
    fade.addColorStop(0.5, '#0008');
    fade.addColorStop(1, '#000');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, this.strip.width, this.strip.height);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.drawImage(pine, 0, 0);
    // Repeat the blended overlap at the first edge too, so that a viewport
    // straddling the wrap sees the exact same pixels on either revolution.
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.strip, 0, this.period, pine.width, this.overlap,
      0, 0, pine.width, this.overlap);
  }

  draw(ctx: CanvasRenderingContext2D, camera: number, height: number, time: number) {
    const { sprites } = this.art;
    const pine = this.art.pine[this.theme];
    const scale = Math.max(WORLD_WIDTH / pine.width, height / this.period);
    const top = ((this.overlap + camera * 0.23 / scale) % this.period + this.period) % this.period;
    ctx.save();
    ctx.scale(WORLD_WIDTH / pine.width, scale);
    ctx.drawImage(this.strip, 0, -top);
    ctx.globalCompositeOperation = 'lighter';
    for (const [i, [x, y]] of this.bulbs.entries()) {
      const pulse = (0.5 + 0.5 * Math.sin(time * (1.6 + i % 3) + i * 23)) ** 3;
      const size = 32 + pulse * 26;
      for (const offset of [-this.period, 0, this.period]) {
        const sy = y + offset - top;
        if (sy < -32 || sy > height / scale + 32) continue;
        const blend = Math.min(1, y / this.overlap, (pine.height - y) / this.overlap);
        ctx.globalAlpha = pulse * blend * 0.51;
        ctx.drawImage(sprites.glint, x - size / 2, sy - size / 2, size, size);
      }
    }
    ctx.restore();

    ctx.save();
    for (let i = 0; i < 48; i++) {
      const x = ((i * 151) % WORLD_WIDTH) + Math.sin(i + time * 0.65) * 10;
      const y = (i * 237 + time * (9 + i % 13) - camera * 0.36) % (height + 40) - 20;
      const size = i % 7 === 0 ? 14 + i % 9 : 2 + i % 4;
      ctx.globalAlpha = 0.35 + 0.22 * Math.sin(time + i);
      ctx.drawImage(sprites.snow, x - size / 2, y, size, size);
    }
    ctx.restore();
  }
}
