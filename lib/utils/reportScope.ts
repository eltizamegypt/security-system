import type { SupabaseClient } from "@supabase/supabase-js";

export type ReportScope = {
  anchorSiteId: string;
  memberSiteIds: string[];
  siteNames: Record<string, string>;
  unified: boolean;
  displayName: string | null;
};

export const singleSiteScope = (siteId: string): ReportScope => ({
  anchorSiteId: siteId, memberSiteIds: [siteId], siteNames: {}, unified: false, displayName: null,
});

type ClientRow = { id: string; name: string | null; unified_monthly_report: boolean; unified_report_site_id: string | null };

export async function resolveReportScope(supabase: SupabaseClient, siteId: string): Promise<ReportScope> {
  const { data: site } = await supabase.from("sites").select("client_id").eq("id", siteId).maybeSingle();
  if (!site?.client_id) return singleSiteScope(siteId);
  const { data: c } = await supabase.from("clients")
    .select("id, name, unified_monthly_report, unified_report_site_id").eq("id", site.client_id).maybeSingle();
  const client = c as ClientRow | null;
  if (!client?.unified_monthly_report || client.unified_report_site_id !== siteId) return singleSiteScope(siteId);
  const { data: rows } = await supabase.from("sites").select("id, name_ar").eq("client_id", client.id).eq("status", "active");
  const sites = (rows ?? []) as { id: string; name_ar: string | null }[];
  const ids = sites.map((s) => s.id);
  if (!ids.includes(siteId)) ids.push(siteId);
  return {
    anchorSiteId: siteId,
    memberSiteIds: ids,
    siteNames: Object.fromEntries(sites.map((s) => [s.id, s.name_ar ?? ""])),
    unified: true,
    displayName: client.name,
  };
}

export async function collapseUnifiedSites(
  supabase: SupabaseClient,
  sites: { id: string; name: string }[],
): Promise<{ id: string; name: string }[]> {
  if (sites.length === 0) return sites;
  const { data: rows } = await supabase.from("sites").select("id, client_id").in("id", sites.map((s) => s.id));
  const clientOf = new Map(((rows ?? []) as { id: string; client_id: string }[]).map((r) => [r.id, r.client_id]));
  const clientIds = Array.from(new Set(Array.from(clientOf.values())));
  const { data: cs } = await supabase.from("clients")
    .select("id, name, unified_monthly_report, unified_report_site_id").in("id", clientIds).eq("unified_monthly_report", true);
  const unified = new Map(((cs ?? []) as ClientRow[]).filter((c) => c.unified_report_site_id).map((c) => [c.id, c]));
  if (unified.size === 0) return sites;
  const out: { id: string; name: string }[] = [];
  const done = new Set<string>();
  for (const s of sites) {
    const cid = clientOf.get(s.id);
    const u = cid ? unified.get(cid) : undefined;
    if (!u) { out.push(s); continue; }
    if (done.has(u.id)) continue;
    done.add(u.id);
    out.push({ id: u.unified_report_site_id as string, name: u.name ?? s.name });
  }
  return out;
}
