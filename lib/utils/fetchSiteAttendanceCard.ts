import { createClient } from "@/lib/supabase/client";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { fetchClientLogoForSite } from "@/lib/utils/clientLogo";

export type DayAtt = Record<string, { required: number; present: number; status: "not_reported" | "needs_correction" | "reported" | "approved" }>;

export async function fetchDayAttendance(siteIds: string[], dateStr: string, shiftCode: "day" | "night"): Promise<DayAtt> {
  const supabase = createClient();
  const { data: shifts } = await supabase.from("shifts").select("id, code");
  const shiftId = (shifts ?? []).find((s: { code: string }) => s.code === (shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT"))?.id;
  if (!shiftId || siteIds.length === 0) return {};
  const { data } = await supabase
    .from("attendance")
    .select("site_id, status, attendance_lines(required_count, present_count)")
    .eq("operational_date", dateStr)
    .eq("shift_id", shiftId)
    .in("site_id", siteIds);
  const rows = (data ?? []) as unknown as { site_id: string; status: string; attendance_lines: { required_count: number; present_count: number }[] | null }[];
  const out: DayAtt = {};
  for (const id of siteIds) {
    const row = rows.find((r) => r.site_id === id);
    let required = 0, present = 0;
    for (const l of row?.attendance_lines ?? []) { required += l.required_count ?? 0; present += l.present_count ?? 0; }
    out[id] = {
      required, present,
      status: !row ? "not_reported" : row.status === "approved" ? "approved" : row.status === "draft" ? "needs_correction" : "reported",
    };
  }
  return out;
}
export async function fetchSiteAttendanceCard(siteId: string, siteName: string, shiftCode: "day" | "night", date: string): Promise<{
  card: ExportData; attId: string | null; attStatus: string | null;
  logbookPhotoUrl: string | null; teamPhotoUrls: string[] | null;
}> {
  const supabase = createClient();
  const logo = await fetchClientLogoForSite(supabase, siteId);
  const logoFields = { clientLogo: logo?.dataUrl ?? null, clientLogoRatio: logo?.ratio };
  const empty: ExportData = { siteId, siteName, shiftLabel: shiftCode === "day" ? "الوردية النهارية" : "الوردية الليلية", date, code: "", totalRequired: 0, totalPresent: 0, coverage: 0, roles: [], equipment: [], ...logoFields };
  const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
  if (!shiftRow) return { card: empty, attId: null, attStatus: null, logbookPhotoUrl: null, teamPhotoUrls: null };
  const { data: att } = await supabase.from("attendance")
    .select("id, code, status, recorded_at, updated_at, operational_date, logbook_photo_url, team_photo_urls")
    .eq("site_id", siteId).eq("shift_id", shiftRow.id).eq("operational_date", date).maybeSingle();
  if (!att) return { card: empty, attId: null, attStatus: null, logbookPhotoUrl: null, teamPhotoUrls: null };
  const [{ data: lines }, { data: equip }] = await Promise.all([
    supabase.from("attendance_lines").select("required_count, present_count, ref_manpower_roles(name_ar, display_order)").eq("attendance_id", att.id),
    supabase.from("attendance_equipment").select("contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)").eq("attendance_id", att.id),
  ]);
  const sortedLines = ((lines ?? []) as unknown as { required_count: number; present_count: number; ref_manpower_roles: { name_ar: string; display_order: number | null } | null }[])
    .sort((a, b) => (a.ref_manpower_roles?.display_order ?? 999) - (b.ref_manpower_roles?.display_order ?? 999));
  const totalRequired = sortedLines.reduce((s, l) => s + l.required_count, 0);
  const totalPresent = sortedLines.reduce((s, l) => s + l.present_count, 0);
  return {
    card: {
      ...logoFields,
      siteId, siteName, shiftLabel: shiftCode === "day" ? "الوردية النهارية" : "الوردية الليلية", date: att.operational_date, code: att.code,
      approvedAt: att.status === "approved" ? att.updated_at : null, submittedAt: att.recorded_at,
      totalRequired, totalPresent, coverage: totalRequired > 0 ? Math.round((totalPresent / totalRequired) * 100) : 0,
      roles: sortedLines.map((l) => ({ name: l.ref_manpower_roles?.name_ar ?? "—", required: l.required_count, present: l.present_count })),
      equipment: ((equip ?? []) as unknown as { contractual_qty: number; available_qty: number; damaged_flag: boolean; damaged_note: string | null; ref_equipment_types: { name_ar: string } | null }[])
        .map((e) => ({ name: e.ref_equipment_types?.name_ar ?? "—", contractual: e.contractual_qty, available: e.available_qty, damaged: e.damaged_flag, note: e.damaged_note ?? "" })),
    },
    attId: att.id, attStatus: att.status,
    logbookPhotoUrl: (att as unknown as { logbook_photo_url: string | null }).logbook_photo_url ?? null,
    teamPhotoUrls: (att as unknown as { team_photo_urls: string[] | null }).team_photo_urls ?? null,
  };
}
