import type { SupabaseClient } from "@supabase/supabase-js";

export type SiteReadiness = {
  hasLogo: boolean;
  hasCoords: boolean;
  contractStatus: "none" | "draft" | "active" | "expired" | "archived";
  roleCount: number;
  equipmentCount: number;
  teamCount: number;
  operatorCount: number;
  pointCount: number;
  photoCount: number;
  sheetCount: number;
};

export const EMPTY_READINESS: SiteReadiness = {
  hasLogo: false, hasCoords: false, contractStatus: "none", roleCount: 0, equipmentCount: 0,
  teamCount: 0, operatorCount: 0, pointCount: 0, photoCount: 0, sheetCount: 0,
};

export async function fetchReadinessForSites(
  supabase: SupabaseClient, siteIds: string[],
): Promise<Record<string, SiteReadiness>> {
  const out: Record<string, SiteReadiness> = {};
  siteIds.forEach((id) => { out[id] = { ...EMPTY_READINESS }; });
  if (siteIds.length === 0) return out;

  const [sitesRes, ctrRes, structRes, eqRes, teamRes, opRes, ptRes, phRes, shRes] = await Promise.all([
    supabase.from("sites").select("id, logo_url, logo_from_client, geo_lat, geo_lng, clients(logo_url)").in("id", siteIds),
    supabase.from("contracts").select("site_id, status, created_at").in("site_id", siteIds).neq("status", "archived").order("created_at", { ascending: false }),
    supabase.from("site_structures").select("id, site_id, created_at").in("site_id", siteIds).eq("status", "active").order("created_at", { ascending: false }),
    supabase.from("site_equipment").select("site_id").in("site_id", siteIds).eq("status", "active"),
    supabase.from("user_site_assignments").select("site_id").in("site_id", siteIds).eq("status", "active"),
    supabase.from("site_operators").select("site_id").in("site_id", siteIds).eq("active", true),
    supabase.from("deployment_points").select("site_id").in("site_id", siteIds).eq("status", "active"),
    supabase.from("site_photos").select("site_id").in("site_id", siteIds),
    supabase.from("ref_report_categories").select("site_id").in("site_id", siteIds).eq("status", "active"),
  ]);

  const bump = (rows: unknown, key: keyof SiteReadiness) => {
    ((rows ?? []) as { site_id: string }[]).forEach((r) => {
      if (out[r.site_id]) (out[r.site_id][key] as number) += 1;
    });
  };
  bump(eqRes.data, "equipmentCount"); bump(teamRes.data, "teamCount"); bump(opRes.data, "operatorCount");
  bump(ptRes.data, "pointCount"); bump(phRes.data, "photoCount"); bump(shRes.data, "sheetCount");

  type SiteRow = { id: string; logo_url: string | null; logo_from_client: boolean | null; geo_lat: number | null; geo_lng: number | null; clients: { logo_url: string | null } | { logo_url: string | null }[] | null };
  ((sitesRes.data ?? []) as unknown as SiteRow[]).forEach((s) => {
    const cl = Array.isArray(s.clients) ? s.clients[0] : s.clients;
    out[s.id].hasLogo = s.logo_from_client ? !!cl?.logo_url : !!s.logo_url;
    out[s.id].hasCoords = s.geo_lat != null && s.geo_lng != null;
  });
  const seenCtr = new Set<string>();
  ((ctrRes.data ?? []) as { site_id: string; status: SiteReadiness["contractStatus"] }[]).forEach((c) => {
    if (seenCtr.has(c.site_id)) return;
    seenCtr.add(c.site_id);
    out[c.site_id].contractStatus = c.status;
  });

  const structBySite: Record<string, string> = {};
  ((structRes.data ?? []) as { id: string; site_id: string }[]).forEach((s) => { if (!structBySite[s.site_id]) structBySite[s.site_id] = s.id; });
  const structIds = Object.values(structBySite);
  if (structIds.length > 0) {
    const { data: vers } = await supabase.from("site_structure_versions").select("id, site_structure_id, version_no").in("site_structure_id", structIds);
    const latestVer: Record<string, { id: string; no: number }> = {};
    ((vers ?? []) as { id: string; site_structure_id: string; version_no: number }[]).forEach((v) => {
      const cur = latestVer[v.site_structure_id];
      if (!cur || v.version_no > cur.no) latestVer[v.site_structure_id] = { id: v.id, no: v.version_no };
    });
    const verIds = Object.values(latestVer).map((v) => v.id);
    if (verIds.length > 0) {
      const { data: lines } = await supabase.from("structure_lines").select("version_id").in("version_id", verIds);
      const perVer: Record<string, number> = {};
      ((lines ?? []) as { version_id: string }[]).forEach((l) => { perVer[l.version_id] = (perVer[l.version_id] ?? 0) + 1; });
      Object.entries(structBySite).forEach(([siteId, structId]) => {
        const v = latestVer[structId];
        if (v) out[siteId].roleCount = perVer[v.id] ?? 0;
      });
    }
  }
  return out;
}

export async function fetchSiteReadiness(supabase: SupabaseClient, siteId: string): Promise<SiteReadiness> {
  return (await fetchReadinessForSites(supabase, [siteId]))[siteId];
}

export type WizardStepKey = "basics" | "contract" | "structure" | "team" | "place" | "reports" | "review";

export function stepDone(key: WizardStepKey, r: SiteReadiness): boolean {
  switch (key) {
    case "basics": return r.hasLogo && r.hasCoords;
    case "contract": return r.contractStatus === "active";
    case "structure": return r.roleCount > 0;
    case "team": return r.teamCount > 0;
    case "place": return r.pointCount > 0;
    case "reports": return r.sheetCount > 0;
    case "review": return false;
  }
}
