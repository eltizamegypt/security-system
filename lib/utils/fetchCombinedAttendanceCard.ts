import { createClient } from "@/lib/supabase/client";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { fetchClientLogoForSite } from "@/lib/utils/clientLogo";

export async function fetchCombinedAttendanceCard(
  groupLabel: string,
  siteIds: string[],
  shiftCode: "day" | "night",
  date: string
): Promise<{ card: ExportData }> {
  const supabase = createClient();
  const logo = siteIds.length > 0 ? await fetchClientLogoForSite(supabase, siteIds[0]) : null;
  const logoFields = { clientLogo: logo?.dataUrl ?? null, clientLogoRatio: logo?.ratio };
  const empty: ExportData = {
    siteId: siteIds[0] ?? null, siteName: groupLabel, shiftLabel: shiftCode === "day" ? "الوردية النهارية" : "الوردية الليلية", date, code: "",
    totalRequired: 0, totalPresent: 0, coverage: 0, roles: [], equipment: [], ...logoFields,
  };
  if (siteIds.length === 0) return { card: empty };

  const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
  if (!shiftRow) return { card: empty };

  const { data: attRows } = await supabase.from("attendance")
    .select("id").eq("shift_id", shiftRow.id).eq("operational_date", date).in("site_id", siteIds);
  const attIds = ((attRows ?? []) as { id: string }[]).map((a) => a.id);
  if (attIds.length === 0) return { card: empty };

  const [{ data: lines }, { data: equip }] = await Promise.all([
    supabase.from("attendance_lines").select("required_count, present_count, ref_manpower_roles(name_ar, display_order)").in("attendance_id", attIds),
    supabase.from("attendance_equipment").select("contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)").in("attendance_id", attIds),
  ]);

  type LineRow = { required_count: number; present_count: number; ref_manpower_roles: { name_ar: string; display_order: number | null } | null };
  const roleMap = new Map<string, { required: number; present: number; order: number }>();
  ((lines ?? []) as unknown as LineRow[]).forEach((l) => {
    const name = l.ref_manpower_roles?.name_ar ?? "—";
    const order = l.ref_manpower_roles?.display_order ?? 999;
    const cur = roleMap.get(name) ?? { required: 0, present: 0, order };
    cur.required += l.required_count ?? 0;
    cur.present += l.present_count ?? 0;
    roleMap.set(name, cur);
  });
  const roles = Array.from(roleMap.entries())
    .sort((a, b) => a[1].order - b[1].order)
    .map(([name, v]) => ({ name, required: v.required, present: v.present }));

  type EquipRow = { contractual_qty: number; available_qty: number; damaged_flag: boolean; damaged_note: string | null; ref_equipment_types: { name_ar: string } | null };
  const equipMap = new Map<string, { contractual: number; available: number; damaged: boolean; note: string }>();
  ((equip ?? []) as unknown as EquipRow[]).forEach((e) => {
    const name = e.ref_equipment_types?.name_ar ?? "—";
    const cur = equipMap.get(name) ?? { contractual: 0, available: 0, damaged: false, note: "" };
    cur.contractual += e.contractual_qty ?? 0;
    cur.available += e.available_qty ?? 0;
    if (e.damaged_flag) { cur.damaged = true; cur.note = cur.note ? `${cur.note}، ${e.damaged_note ?? ""}` : (e.damaged_note ?? ""); }
    equipMap.set(name, cur);
  });
  const equipment = Array.from(equipMap.entries()).map(([name, v]) => ({ name, ...v }));

  const totalRequired = roles.reduce((s, r) => s + r.required, 0);
  const totalPresent = roles.reduce((s, r) => s + r.present, 0);

  return {
    card: {
      ...logoFields,
      siteId: siteIds[0] ?? null,
      siteName: groupLabel, shiftLabel: shiftCode === "day" ? "الوردية النهارية" : "الوردية الليلية", date, code: "Combined",
      approvedAt: null, submittedAt: null,
      totalRequired, totalPresent, coverage: totalRequired > 0 ? Math.round((totalPresent / totalRequired) * 100) : 0,
      roles, equipment,
    },
  };
}
