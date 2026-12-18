export function stripWhiteBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const isWhite = (i: number) => d[i + 3] > 200 && d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235;
  let edge = 0, edgeWhite = 0;
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { edge++; if (isWhite((y * w + x) * 4)) edgeWhite++; }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { edge++; if (isWhite((y * w + x) * 4)) edgeWhite++; }
  if (edgeWhite / edge < 0.9) return;

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (seen[p] || !isWhite(p * 4)) return;
    seen[p] = 1; stack.push(p);
  };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }
  for (let p = 0; p < seen.length; p++) if (seen[p]) d[p * 4 + 3] = 0;
  ctx.putImageData(img, 0, 0);
}

export function stripAllWhite(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const m = Math.min(d[i], d[i + 1], d[i + 2]);
    if (m >= 240) d[i + 3] = 0;
    else if (m >= 215) d[i + 3] = Math.round(d[i + 3] * ((240 - m) / 25));
  }
  ctx.putImageData(img, 0, 0);
}
