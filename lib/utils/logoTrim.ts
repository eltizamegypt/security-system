export type TrimmedLogo = { src: string; ratio: number };

const cache = new Map<string, Promise<TrimmedLogo | null>>();

function process(url: string): Promise<TrimmedLogo | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const plain = { src: url, ratio: img.naturalWidth / img.naturalHeight || 2 };
      try {
        const k = Math.min(1, 600 / img.naturalWidth);
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(plain);
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 30) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) return resolve(plain);
        const out = document.createElement("canvas");
        out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
        out.getContext("2d")?.drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
        resolve({ src: out.toDataURL("image/png"), ratio: out.width / out.height });
      } catch {
        resolve(plain);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function trimLogo(url: string): Promise<TrimmedLogo | null> {
  let p = cache.get(url);
  if (!p) {
    p = process(url);
    cache.set(url, p);
    void p.then((r) => { if (!r) cache.delete(url); });
  }
  return p;
}

export function opticalSize(ratio: number, area: number, maxW: number, maxH: number) {
  let h = Math.sqrt(area / ratio), w = h * ratio;
  if (w > maxW) { w = maxW; h = w / ratio; }
  if (h > maxH) { h = maxH; w = h * ratio; }
  return { width: Math.round(w), height: Math.round(h) };
}
