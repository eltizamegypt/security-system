import { stripAllWhite,stripWhiteBackground } from "./logoBackground";
import { cropRect,recolor,removeColor,type CropPct,type RGB } from "./logoPixels";

export type LogoFitOptions = {
  removeBg: boolean; trim: boolean; deepClean?: boolean;
  keyColor?: { rgb: RGB; tolerance: number; everywhere: boolean } | null;
  recolorTo?: RGB | null;
  crop?: CropPct | null;
};

export type FitResult = { file: File; white: boolean };

function looksWhite(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const d = ctx.getImageData(0, 0, w, h).data;
  let op = 0, light = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) continue;
    op++;
    if (Math.min(d[i], d[i + 1], d[i + 2]) > 200) light++;
  }
  return op > 0 && light / op > 0.85;
}

export async function fitLogoDetailed(file: File, opts: LogoFitOptions, maxDim = 512): Promise<FitResult> {
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.type === "image/gif") return { file, white: false };
  const bitmap = await createImageBitmap(file);
  const cut = opts.crop ? cropRect(bitmap.width, bitmap.height, opts.crop) : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
  const scale = Math.min(1, maxDim / Math.max(cut.width, cut.height));
  const w = Math.max(1, Math.round(cut.width * scale));
  const h = Math.max(1, Math.round(cut.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { file, white: false };
  ctx.drawImage(bitmap, cut.x, cut.y, cut.width, cut.height, 0, 0, w, h);
  if (opts.removeBg) stripWhiteBackground(ctx, w, h);
  if (opts.deepClean) stripAllWhite(ctx, w, h);
  if (opts.keyColor) {
    const img = ctx.getImageData(0, 0, w, h);
    removeColor(img.data, w, h, opts.keyColor.rgb, opts.keyColor.tolerance, opts.keyColor.everywhere);
    ctx.putImageData(img, 0, 0);
  }

  let out = canvas;
  if (opts.trim) {
    const d = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const empty = d[i + 3] < 16 || ((!opts.removeBg && !opts.deepClean && !opts.keyColor) && d[i] > 245 && d[i + 1] > 245 && d[i + 2] > 245);
      if (!empty) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    }
    if (maxX >= minX && maxY >= minY) {
      const cw = maxX - minX + 1, ch = maxY - minY + 1;
      const pad = Math.round(Math.max(cw, ch) * 0.06);
      out = document.createElement("canvas");
      out.width = cw + pad * 2; out.height = ch + pad * 2;
      out.getContext("2d")!.drawImage(canvas, minX, minY, cw, ch, pad, pad, cw, ch);
    }
  }
  if (opts.recolorTo) {
    const octx = out.getContext("2d", { willReadFrequently: true })!;
    const img = octx.getImageData(0, 0, out.width, out.height);
    recolor(img.data, opts.recolorTo);
    octx.putImageData(img, 0, 0);
  }
  const white = looksWhite(out.getContext("2d", { willReadFrequently: true })!, out.width, out.height);
  const blob: Blob | null = await new Promise((resolve) => out.toBlob(resolve, "image/png"));
  if (!blob) return { file, white: false };
  return { file: new File([blob], file.name.replace(/\.\w+$/, ".png"), { type: "image/png" }), white };
}
