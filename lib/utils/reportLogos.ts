import { resolveSiteLogo,type LogoRef } from "./logos";

type LogoHolder = { logo_url: string | null; logo_dark_bg: boolean | null };
type CoverLogoHolder = LogoHolder & {
  logo_from_client?: boolean | null;
  cover_logo_url?: string | null; cover_logo_dark_bg?: boolean | null; cover_logo_from_client?: boolean | null;
};
export function resolveCoverLogo(site: CoverLogoHolder | null | undefined, client: LogoHolder | null | undefined): LogoRef | null {
  if (!site) return null;
  if (site.cover_logo_from_client) return client?.logo_url ? { url: client.logo_url, white: !!client.logo_dark_bg } : null;
  if (site.cover_logo_url) return { url: site.cover_logo_url, white: !!site.cover_logo_dark_bg };
  return resolveSiteLogo(site, client);
}

export type LogoSet = { dark: string; light: string; opaque: boolean };

const setCache = new Map<string, LogoSet>();
export async function prepareLogoSet(ref: LogoRef | null): Promise<LogoSet | null> {
  if (!ref) return null;
  const key = `${ref.url}|${ref.white}`;
  const hit = setCache.get(key);
  if (hit) return hit;
  const fallback: LogoSet = { dark: ref.url, light: ref.url, opaque: false };
  if (typeof document === "undefined") return fallback;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = ref.url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return fallback;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0);
    const src = ctx.getImageData(0, 0, w, h);
    let hasAlpha = false;
    for (let i = 3; i < src.data.length; i += 4) { if (src.data[i] < 250) { hasAlpha = true; break; } }
    if (!hasAlpha) {
      const opaque: LogoSet = { dark: ref.url, light: ref.url, opaque: true };
      setCache.set(key, opaque);
      return opaque;
    }
    const tint = (rgb: number) => {
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const cx = c.getContext("2d")!;
      const d = cx.createImageData(w, h);
      for (let i = 0; i < src.data.length; i += 4) { d.data[i] = rgb; d.data[i + 1] = rgb; d.data[i + 2] = rgb; d.data[i + 3] = src.data[i + 3]; }
      cx.putImageData(d, 0, 0);
      return c.toDataURL("image/png");
    };
    const out: LogoSet = { dark: ref.white ? ref.url : tint(255), light: ref.white ? tint(0) : ref.url, opaque: false };
    setCache.set(key, out);
    return out;
  } catch {
    return fallback;
  }
}

