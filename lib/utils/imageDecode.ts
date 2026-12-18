export async function decodeForUpload(file: File, maxDim: number): Promise<ImageBitmap | null> {
  let dims: { w: number; h: number } | null = null;
  try {
    const url = URL.createObjectURL(file);
    try {
      dims = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
        img.onerror = () => reject(new Error("img"));
        img.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {  }
  if (dims && dims.w > 0 && dims.h > 0) {
    const scale = Math.min(1, maxDim / Math.max(dims.w, dims.h));
    if (scale < 1) {
      try {
        return await createImageBitmap(file, {
          resizeWidth: Math.max(1, Math.round(dims.w * scale)),
          resizeHeight: Math.max(1, Math.round(dims.h * scale)),
          resizeQuality: "medium",
        });
      } catch {  }
    }
  }
  try { return await createImageBitmap(file); } catch { return null; }
}

