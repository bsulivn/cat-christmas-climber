import { createCoats } from './cats';

const names = [
  'ollie-jump', 'ollie-fall', 'ollie-boost',
  'plat-red', 'plat-green', 'plat-gold', 'plat-ice',
  'power-spring', 'power-star', 'power-ornament',
  'hazard-gingerbread', 'hazard-ornament', 'hud-star', 'pause', 'snow', 'glint',
] as const;
export type Sprites = Record<typeof names[number], HTMLImageElement>;
export type Artwork = Awaited<ReturnType<typeof loadArtwork>>;

async function load(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function loadSprites() {
  // The local Tailscale origin can drop requests in a large HTTP/2 burst.
  const sprites = {} as Sprites;
  const queue = [...names];
  async function worker() {
    for (let name = queue.shift(); name; name = queue.shift()) {
      sprites[name] = await load(`./assets/sprites/${name}.png`);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return sprites;
}

// The sheet has flat-bottomed ledges. Taper the lower half once at native
// resolution to give each bauble the round profile of the painted mockup.
// The landing rim and cap retain their original width.
function bowl(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  const width = canvas.width = image.width;
  const height = canvas.height = image.height;
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < height; y++) {
    const depth = Math.max(0, y * 2 / height - 1);
    const inset = width * 0.23 * depth ** 2;
    ctx.drawImage(image, 0, y, width, 1, inset, y, width - inset * 2, 1);
  }
  return canvas;
}

export async function loadArtwork() {
  const [midnight, snowy, sprites] = await Promise.all([
    load('./assets/bg-midnight-pine.jpg'),
    load('./assets/bg-snowy-morning.jpg'),
    loadSprites(),
  ]);
  const platforms = {
    standard: bowl(sprites['plat-red']),
    disappearing: bowl(sprites['plat-green']),
    moving: bowl(sprites['plat-gold']),
    fragile: bowl(sprites['plat-ice']),
  };
  return { pine: { midnight, snowy }, sprites, platforms, coats: createCoats(sprites) };
}
