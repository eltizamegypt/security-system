import type { SupabaseClient } from "@supabase/supabase-js";
import { generateCode } from "@/lib/utils/generateCode";

type Result = { error: string | null; copied: number };

export async function cloneStructureAndEquipment(
  supabase: SupabaseClient, fromSiteId: string, toSiteId: string, toContractId: string,
): Promise<Result> {
  const { data: srcStruct } = await supabase.from("site_structures").select("id")
    .eq("site_id", fromSiteId).eq("status", "active").order("created_at", { ascending: false }).limit(1).maybeSingle();
  let copied = 0;

  if (srcStruct) {
    const { data: srcVer } = await supabase.from("site_structure_versions").select("id")
      .eq("site_structure_id", srcStruct.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
    if (srcVer) {
      const { data: lines } = await supabase.from("structure_lines")
        .select("role_id, shift_id, required_count, rate, display_order").eq("version_id", srcVer.id);
      if (lines && lines.length > 0) {
        let { data: dst } = await supabase.from("site_structures").select("id")
          .eq("site_id", toSiteId).eq("contract_id", toContractId).maybeSingle();
        if (!dst) {
          const code = await generateCode(supabase, "site_structures", "STR");
          const { data: created, error } = await supabase.from("site_structures")
            .insert({ code, site_id: toSiteId, contract_id: toContractId, status: "active" }).select("id").single();
          if (error) return { error: error.message, copied };
          dst = created;
        }
        const { data: existing } = await supabase.from("site_structure_versions").select("version_no")
          .eq("site_structure_id", dst!.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
        const today = new Date();
        const eff = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        const { data: ver, error: vErr } = await supabase.from("site_structure_versions").insert({
          site_structure_id: dst!.id, version_no: ((existing?.version_no as number | undefined) ?? 0) + 1,
          effective_date: eff, valid_from: eff,
        }).select("id").single();
        if (vErr) return { error: vErr.message, copied };
        const { error: lErr } = await supabase.from("structure_lines")
          .insert(lines.map((l) => ({ ...l, version_id: ver.id })));
        if (lErr) return { error: lErr.message, copied };
        copied += lines.length;
      }
    }
  }

  const { data: eq } = await supabase.from("site_equipment").select("equipment_type_id, contractual_qty")
    .eq("site_id", fromSiteId).eq("status", "active");
  if (eq && eq.length > 0) {
    const { error } = await supabase.from("site_equipment")
      .insert(eq.map((e) => ({ ...e, site_id: toSiteId, status: "active" })));
    if (error) return { error: error.message, copied };
    copied += eq.length;
  }
  return { error: null, copied };
}

export async function cloneReportSheets(
  supabase: SupabaseClient, fromSiteId: string, toSiteId: string,
): Promise<Result> {
  const { data: cats } = await supabase.from("ref_report_categories")
    .select("code, name, name_ar, section_kind, display_order, is_system, export_target, export_sheet_name, export_title, export_config, id")
    .eq("site_id", fromSiteId).eq("status", "active").order("display_order");
  if (!cats || cats.length === 0) return { error: null, copied: 0 };

  let copied = 0;
  for (const c of cats) {
    const { id: srcId, ...rest } = c as typeof c & { id: string };
    const { data: newCat, error } = await supabase.from("ref_report_categories")
      .insert({ ...rest, site_id: toSiteId, status: "active" }).select("id").single();
    if (error) return { error: error.message, copied };
    copied += 1;

    const [{ data: groups }, { data: fields }] = await Promise.all([
      supabase.from("report_category_field_groups").select("id, label_ar, color, display_order").eq("category_id", srcId).eq("status", "active"),
      supabase.from("report_category_fields")
        .select("code, field_key, label_ar, field_type, options, color, required, display_order, monthly_aggregation, group_id")
        .eq("category_id", srcId).eq("status", "active").order("display_order"),
    ]);
    const groupMap: Record<string, string> = {};
    for (const g of groups ?? []) {
      const { id: gid, ...grest } = g as typeof g & { id: string };
      const { data: ng, error: gErr } = await supabase.from("report_category_field_groups")
        .insert({ ...grest, category_id: newCat.id }).select("id").single();
      if (gErr) return { error: gErr.message, copied };
      groupMap[gid] = ng.id;
    }
    if (fields && fields.length > 0) {
      const stamp = Date.now().toString(36);
      const { error: fErr } = await supabase.from("report_category_fields").insert(
        fields.map((f, i) => ({
          ...f, category_id: newCat.id, status: "active",
          code: `${f.field_key}__${stamp}${i}`,
          group_id: f.group_id ? groupMap[f.group_id] ?? null : null,
        })),
      );
      if (fErr) return { error: fErr.message, copied };
    }
  }
  return { error: null, copied };
}

export async function deleteSiteIfEmpty(supabase: SupabaseClient, siteId: string): Promise<{ error: string | null }> {
  const { data, error } = await supabase.rpc("delete_empty_site", { p_site_id: siteId });
  if (error) return { error: error.message };
  if (data) return { error: String(data) };
  const { count } = await supabase.from("sites").select("id", { count: "exact", head: true }).eq("id", siteId);
  if ((count ?? 0) > 0) return { error: "لم يتم الحذف — استخدم الأرشفة." };
  return { error: null };
}
