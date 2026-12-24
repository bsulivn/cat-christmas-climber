# Cat Christmas Climber

A mobile-first Doodle Jump clone in a hand-drawn **crayon on graph-paper notebook** art style where a festive cat climbs an endless Christmas tree.

## Features
- **4 Selectable Crayon Cats**: **Ollie** (black cat with golden eyes, red collar, and Santa hat), **Ginger Tabby**, **Tuxedo**, and **Calico** with expressive jump/fall/boost poses and animated ears & tail.
- **Evolving Notebook Christmas Tree**: Hand-drawn pine boughs, twinkling fairy lights, margin doodles, and falling snow that transition from lower branches to mid-tree ornaments and a starry treetop night sky.
- **Classic Doodle Jump Gameplay**:
  - Automatic upward bounce, horizontal screen wrap-around, smooth upward camera, and progressive difficulty.
  - **Platforms**: Sturdy pine branches, moving tinsel/garland branches, fragile dry twigs (snap with crayon splinters), and disappearing snow-dusted branches.
  - **Power-ups**: Candy-cane spring, Christmas ornament trampoline, and Star Topper jetpack boost.
  - **Festive Hazards (1,500+ score)**: Patrolling grumpy gingerbread men and swinging ornaments — bounce on top to stomp them for bonus points!
- **Synthesized Web Audio SFX**: Playful bounce, twig snap, snow poof, spring, ornament bell, star boost, high-score jingle, and game over — with a persistent mute toggle.
- **Mobile-First & Desktop Controls**:
  - **iPhone / Mobile**: Requests iOS `DeviceOrientationEvent.requestPermission()` on Play for tilt (gyro) steering, plus seamless touch-drag / tap fallback and a Tilt/Touch toggle.
  - **Desktop**: `ArrowLeft` / `ArrowRight` or `A` / `D` keys, or mouse drag. `P` / `Esc` pauses.

## Local Development
```bash
npm install
npm run dev
```

## Testing on iPhone (Local Network)
1. Start the dev server with `npm run dev` (already binds to `--host`).
2. Note the **Network** URL printed by Vite (e.g., `http://192.168.1.42:5173`).
3. Open that URL in Safari on your iPhone on the same Wi-Fi network.
   - *Note*: iOS Safari requires **HTTPS** to grant `DeviceOrientationEvent` (tilt/gyro) permission. Over plain `http://` on LAN, the game automatically falls back to **Touch** drag controls. To test iOS tilt controls, deploy to Cloudflare Pages (HTTPS) or tunnel via `cloudflared tunnel --url http://localhost:5173`.

## Build & Test
```bash
npm test
npm run build
```

## Deploy to Cloudflare Pages
Static output is built to `dist/`:
```bash
npm run build
npx wrangler pages deploy dist --project-name cat-christmas-climber
```
Or connect this repository in the Cloudflare Pages dashboard with:
- **Build command**: `npm run build`
- **Build output directory**: `dist`
