export type LogoRef = { url: string; white: boolean };

type LogoHolder = { logo_url: string | null; logo_dark_bg: boolean | null };
type SiteLogoHolder = LogoHolder & { logo_from_client?: boolean | null };

export function resolveSiteLogo(site: SiteLogoHolder | null | undefined, client: LogoHolder | null | undefined): LogoRef | null {
  if (!site) return null;
  if (site.logo_from_client) return client?.logo_url ? { url: client.logo_url, white: !!client.logo_dark_bg } : null;
  return site.logo_url ? { url: site.logo_url, white: !!site.logo_dark_bg } : null;
}

export function logoRef(h: LogoHolder | null | undefined): LogoRef | null {
  return h?.logo_url ? { url: h.logo_url, white: !!h.logo_dark_bg } : null;
}

export function logoClass(white: boolean, bg: "dark" | "light"): string {
  if (bg === "dark") return white ? "" : "brightness-0 invert";
  return white ? "brightness-0" : "";
}

const cache = new Map<string, string>();
export async function logoDataUrl(ref: LogoRef, bg: "dark" | "light"): Promise<string | null> {
  const key = `${ref.url}|${ref.white}|${bg}`;
  if (cache.has(key)) return cache.get(key)!;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = ref.url;
    await img.decode();
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const recolor = (bg === "dark" && !ref.white) ? 255 : (bg === "light" && ref.white) ? 0 : -1;
    if (recolor >= 0) {
      const d = ctx.getImageData(0, 0, w, h);
      for (let i = 0; i < d.data.length; i += 4) { d.data[i] = recolor; d.data[i + 1] = recolor; d.data[i + 2] = recolor; }
      ctx.putImageData(d, 0, 0);
    }
    const out = canvas.toDataURL("image/png");
    cache.set(key, out);
    return out;
  } catch { return null; }
}

export async function fetchSiteLogoForLight(
  supabase: { from: (t: string) => any }, // eslint-disable-line @typescript-eslint/no-explicit-any
  siteId: string,
): Promise<string | null> {
  const { data } = await supabase.from("sites")
    .select("logo_url, logo_dark_bg, logo_from_client, clients(logo_url, logo_dark_bg)").eq("id", siteId).maybeSingle();
  if (!data) return null;
  const cl = Array.isArray(data.clients) ? data.clients[0] : data.clients;
  const ref = resolveSiteLogo(data, cl);
  if (!ref) return null;
  return lightReady(ref);
}

export async function lightReady(ref: LogoRef): Promise<string> {
  if (!ref.white || typeof document === "undefined") return ref.url;
  return (await logoDataUrl(ref, "light")) ?? ref.url;
}
