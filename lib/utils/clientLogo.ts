import type { createClient } from "@/lib/supabase/client";

export type CardLogo = { dataUrl: string; ratio: number };

const cache = new Map<string, CardLogo | null>();

async function toWhite(url: string): Promise<CardLogo | null> {
  if (cache.has(url)) return cache.get(url) ?? null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) { cache.set(url, null); return null; }
    const scale = Math.min(1, 320 / nw);
    const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { cache.set(url, null); return null; }
    ctx.drawImage(img, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = 255; d.data[i + 1] = 255; d.data[i + 2] = 255; }
    ctx.putImageData(d, 0, 0);
    const out = { dataUrl: canvas.toDataURL("image/png"), ratio: nw / nh };
    cache.set(url, out);
    return out;
  } catch {
    cache.set(url, null);
    return null;
  }
}

export async function fetchClientLogoForSite(
  supabase: ReturnType<typeof createClient>,
  siteId: string,
): Promise<CardLogo | null> {
  const { data } = await supabase.from("sites").select("clients(logo_url)").eq("id", siteId).maybeSingle();
  const raw = (data as unknown as { clients: { logo_url: string | null } | { logo_url: string | null }[] | null } | null)?.clients;
  const url = Array.isArray(raw) ? raw[0]?.logo_url : raw?.logo_url;
  return url ? toWhite(url) : null;
}
