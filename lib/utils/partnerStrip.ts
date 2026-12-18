export type StripSpeed = "slow" | "normal" | "fast";
export type StripConfig = {
  speed: StripSpeed;
  clientOrder: string[];
  itemOrder: Record<string, string[]>;
  hidden: string[];
  asText: string[];
  labels: Record<string, string>;
  scale: Record<string, number>;
  brandClient: Record<string, string>;
};

export const SPEEDS: Record<StripSpeed, number> = { slow: 28, normal: 45, fast: 70 };

export function normalizeConfig(raw: unknown): StripConfig {
  const c = (raw ?? {}) as Partial<StripConfig>;
  return {
    speed: c.speed && c.speed in SPEEDS ? c.speed : "normal",
    clientOrder: c.clientOrder ?? [],
    itemOrder: c.itemOrder ?? {},
    hidden: c.hidden ?? [],
    asText: c.asText ?? [],
    labels: c.labels ?? {},
    scale: c.scale ?? {},
    brandClient: c.brandClient ?? {},
  };
}

export const clampScale = (n: number | undefined) => Math.min(1.5, Math.max(0.6, n || 1));

export type StripClient = { id: string; name_ar: string; logo_url: string | null; logo_dark_bg?: boolean | null };
export type StripSite = { id: string; name_ar: string; client_id: string | null; logo_url: string | null; logo_from_client: boolean | null; logo_dark_bg?: boolean | null };
export type StripBrand = { id: string; name: string; logo_url: string | null; logo_dark_bg?: boolean | null };
export type StripData = { clients: StripClient[]; sites: StripSite[]; brands: StripBrand[]; config: StripConfig };

export type StripItem = { key: string; name: string; white: boolean; scale: number; logo: string | null; ownLogo: string | null; hidden: boolean; kind: "site" | "brand" };
export type StripGroup = { key: string; id: string; name: string; white: boolean; scale: number; logo: string | null; ownLogo: string | null; hidden: boolean; siteCount: number; items: StripItem[] };

function bySaved<T>(list: T[], idOf: (t: T) => string, saved: string[]): T[] {
  const pos = (t: T) => { const i = saved.indexOf(idOf(t)); return i === -1 ? saved.length : i; };
  return list.map((t, i) => [t, i] as const).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map((x) => x[0]);
}

export function buildPartnerGroups({ clients, sites, brands, config }: StripData): StripGroup[] {
  const off = new Set(config.hidden);
  const text = new Set(config.asText);
  const make = (key: string, name: string, logo: string | null, white: boolean, kind: StripItem["kind"]): StripItem => ({
    key, kind, white, scale: clampScale(config.scale[key]), name: config.labels[key]?.trim() || name, ownLogo: logo, logo: text.has(key) ? null : logo, hidden: off.has(key),
  });
  const groups = clients.map((c) => {
    const own = sites.filter((s) => s.client_id === c.id);
    const items = [
      ...own.map((s) => make(`s:${s.id}`, s.name_ar, s.logo_from_client ? null : s.logo_url, !!s.logo_dark_bg, "site")),
      ...brands.filter((b) => config.brandClient[b.id] === c.id).map((b) => make(`b:${b.id}`, b.name, b.logo_url, !!b.logo_dark_bg, "brand")),
    ];
    const key = `c:${c.id}`;
    return {
      key, id: c.id, white: !!c.logo_dark_bg, scale: clampScale(config.scale[key]), name: config.labels[key]?.trim() || c.name_ar, ownLogo: c.logo_url, logo: text.has(key) ? null : c.logo_url,
      hidden: off.has(key), siteCount: own.length, items: bySaved(items, (i) => i.key, config.itemOrder[c.id] ?? []),
    };
  }).filter((g) => g.items.length > 0);
  const bySize = groups.sort((a, b) => b.siteCount - a.siteCount);
  return bySaved(bySize, (g) => g.id, config.clientOrder);
}

export const visibleGroups = (groups: StripGroup[]) =>
  groups.filter((g) => !g.hidden).map((g) => {
    const seen = new Set<string>();
    return {
      ...g,
      items: g.items.filter((i) => {
        if (i.hidden) return false;
        if (!i.logo) return true;
        if (seen.has(i.logo)) return false;
        seen.add(i.logo);
        return true;
      }),
    };
  });
