import { WORLD_WIDTH } from '../game/constants';
import type { Artwork } from './art';

// Centres of bulbs in the 756 × 1344 painting.
const bulbs = [
  [275,62], [448,123], [530,179], [314,214], [408,262], [196,300],
  [459,335], [423,425], [229,460], [154,480], [374,487], [598,482],
  [257,561], [541,589], [644,647], [103,659], [328,697], [581,704],
  [83,811], [278,809], [401,870], [719,882], [605,935], [122,971],
  [241,999], [624,1056], [70,1165], [507,1166], [184,1220],
];

export class PineBackground {
  private strip = document.createElement('canvas');
  private period: number;
  private overlap = 144;

  constructor(private art: Artwork) {
    const { pine } = art;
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
    const { sprites, pine } = this.art;
    const scale = Math.max(WORLD_WIDTH / pine.width, height / this.period);
    const top = ((this.overlap + camera * 0.23 / scale) % this.period + this.period) % this.period;
    ctx.save();
    ctx.scale(WORLD_WIDTH / pine.width, scale);
    ctx.drawImage(this.strip, 0, -top);
    ctx.globalCompositeOperation = 'lighter';
    for (const [i, [x, y]] of bulbs.entries()) {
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
