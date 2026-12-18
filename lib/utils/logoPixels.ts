export type RGB = [number, number, number];

export function removeColor(d: Uint8ClampedArray, w: number, h: number, rgb: RGB, tolerance: number, everywhere: boolean) {
  const limit = 12 + tolerance * 1.8;
  const dist = (i: number) => Math.max(Math.abs(d[i] - rgb[0]), Math.abs(d[i + 1] - rgb[1]), Math.abs(d[i + 2] - rgb[2]));
  const fade = (i: number, v: number) => { if (v > limit * 0.7) d[i + 3] = Math.round(d[i + 3] * ((v - limit * 0.7) / (limit * 0.3))); else d[i + 3] = 0; };
  if (everywhere) {
    for (let i = 0; i < d.length; i += 4) { const v = dist(i); if (v <= limit) fade(i, v); }
    return;
  }
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => {
    if (seen[p]) return;
    const i = p * 4;
    if (d[i + 3] !== 0 && dist(i) > limit) return;
    seen[p] = 1; stack.push(p);
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  for (let p = 0; p < seen.length; p++) if (seen[p] && d[p * 4 + 3] !== 0) fade(p * 4, dist(p * 4));
}

export function recolor(d: Uint8ClampedArray, rgb: RGB) {
  for (let i = 0; i < d.length; i += 4) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; }
}

export type CropPct = { top: number; bottom: number; left: number; right: number };

export function cropRect(w: number, h: number, c: CropPct) {
  const x = Math.min(w - 1, Math.round((w * c.left) / 100));
  const y = Math.min(h - 1, Math.round((h * c.top) / 100));
  return { x, y, width: Math.max(1, w - x - Math.round((w * c.right) / 100)), height: Math.max(1, h - y - Math.round((h * c.bottom) / 100)) };
}
