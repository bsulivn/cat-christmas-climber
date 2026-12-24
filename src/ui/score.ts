// Hand-lettered on the 36px cap height of the reference score.
const glyphs: Record<string, string> = {
  '0': 'M13 2 C0 1 -2 34 12 34 C26 35 26 3 13 2Z',
  '1': 'M3 8 L10 2 L11 33 M5 33 Q10 32 15 33',
  '2': 'M3 9 C6 -2 25 0 19 14 Q16 20 2 33 Q9 32 21 33',
  '3': 'M3 6 C13 -3 30 4 11 16 C29 17 22 41 2 31',
  '4': 'M19 34 L18 2 L2 22 Q12 23 23 22',
  '5': 'M20 3 L5 3 L4 16 C26 7 27 42 2 32',
  '6': 'M18 2 Q1 12 3 26 C6 41 28 33 20 20 Q14 12 4 21',
  '7': 'M2 3 Q11 2 22 3 Q10 23 8 34',
  '8': 'M12 17 C-16 1 38 -5 12 17 C-21 39 46 41 12 17Z',
  '9': 'M6 34 Q23 22 21 10 C19 -4 -2 2 4 15 Q10 23 20 15',
  ',': 'M3 32 Q8 32 3 40',
};

export function paintScore(canvas: HTMLCanvasElement, score: number) {
  const label = score.toLocaleString('en-US');
  if (canvas.textContent === label) return;
  canvas.textContent = label;
  canvas.setAttribute('aria-label', `Score ${label}`);
  const advance = (char: string) => char === ',' ? 12 : char === '1' ? 21 : 28;
  canvas.width = (4 + Array.from(label).reduce((w, c) => w + advance(c), 0)) * 2;
  canvas.height = 92;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.translate(2, 2);
  ctx.lineWidth = 5.2;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffe3a3';
  for (const char of label) {
    ctx.stroke(new Path2D(glyphs[char]));
    ctx.translate(advance(char), 0);
  }
  // Stable flecks across score changes, clipped to the lettering.
  ctx.resetTransform();
  ctx.globalCompositeOperation = 'source-atop';
  let seed = 53;
  for (let i = 0; i < canvas.width * canvas.height / 5; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    ctx.fillStyle = seed & 1 ? '#fffbe899' : '#86492259';
    ctx.fillRect((seed >>> 8) % canvas.width, (seed >>> 18) % canvas.height, 2, 2);
  }
}
