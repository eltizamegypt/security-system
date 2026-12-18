import { createClient } from "@/lib/supabase/client";

export type RoleNode = { name: string; count: number; order: number };
export type SiteBoth = { day: RoleNode[]; night: RoleNode[] };

export async function fetchSiteRoleNodes(
  supabase: ReturnType<typeof createClient>,
  siteId: string,
  shiftCode: "day" | "night"
): Promise<RoleNode[]> {
  const { data: contract } = await supabase.from("contracts").select("id").eq("site_id", siteId).eq("status", "active").maybeSingle();
  if (!contract) return [];
  const { data: structure } = await supabase.from("site_structures").select("id").eq("contract_id", contract.id).maybeSingle();
  if (!structure) return [];
  const { data: version } = await supabase.from("site_structure_versions").select("id")
    .eq("site_structure_id", structure.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
  if (!version) return [];
  const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
  if (!shiftRow) return [];
  const { data: lines } = await supabase
    .from("structure_lines")
    .select("required_count, ref_manpower_roles(name_ar, display_order)")
    .eq("version_id", version.id).eq("shift_id", shiftRow.id);

  const byRole: Record<string, RoleNode> = {};
  ((lines ?? []) as unknown as { required_count: number; ref_manpower_roles: { name_ar: string; display_order: number | null } | null }[])
    .forEach((l) => {
      const name = l.ref_manpower_roles?.name_ar ?? "غير محدد";
      const order = l.ref_manpower_roles?.display_order ?? 999;
      if (!byRole[name]) byRole[name] = { name, count: 0, order };
      byRole[name].count += l.required_count ?? 0;
    });
  return Object.values(byRole).sort((a, b) => a.order - b.order);
}

export async function fetchSiteBoth(supabase: ReturnType<typeof createClient>, siteId: string): Promise<SiteBoth> {
  const [day, night] = await Promise.all([
    fetchSiteRoleNodes(supabase, siteId, "day"),
    fetchSiteRoleNodes(supabase, siteId, "night"),
  ]);
  return { day, night };
}
