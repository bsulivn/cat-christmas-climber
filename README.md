# Cat Christmas Climber

Climb an endless Christmas tree in **Snowy Morning** or **Midnight Pine**. The game follows your device’s light or dark appearance until you choose a mode on the title or pause screen. Pick Ollie, Lil’ Son, Mia or Miss Meow. Each cat has a jump, fall and star-boost pose.

## Playing

- Bounce automatically and steer left or right. The sides wrap around.
- Red ornaments are stable. Gold ones move, mint ones disappear after one bounce, and cracked blue ones shatter.
- Land on a candy-cane spring, red bauble or star jetpack for an extra boost.
- Starting at 1,500 points, stomp gingerbread cookies and swinging purple ornaments from above.
- Tap the hanging pause ornament to see your best score and height, adjust controls or mute sound effects.

On mobile, choose **Tilt + Touch** and allow motion access on Play. Press either half of the screen to override tilt, then lift your finger to resume. If motion is blocked, use **Retry tilt** on the pause screen after allowing access in your browser. **Touch only** disables the sensor. On desktop, steer with the arrow keys, A and D, or a mouse drag. P and Escape toggle pause.

## Shared scores

**Best** is personal to this browser. Use **Post score** after a run to share your chosen name and score on the global top 25. Cloudflare Pages hosts the API and existing LEADERBOARD KV namespace. GitHub Pages and the private playtest use the same endpoint. Updates may take time to propagate between regions. Failed submissions offer a retry and never silently publish older local scores.

For isolated testing, run `npm run build` and `npx wrangler pages dev dist`. Plain Vite has no score API.

## Rebuilding the artwork

The four source JPEGs live in `assets-raw/`. The approved `mockups/direction-b-midnight-pine.jpg` supplies the extra red bauble, score star, pause ornament, snowflake and glint. To regenerate the PNGs and verify the alpha masks, run

```bash
uv run scripts/slice-sprites.py
```

The script pins its own dependencies. Vite copies the checked-in `public/assets/` into the production build. Players and the Pages build need no Python environment.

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
