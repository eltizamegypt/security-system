import { createClient } from "@/lib/supabase/client";
import { fetchSiteLogoForLight } from "@/lib/utils/logos";
import type { RoleRow,EquipmentRow } from "./monthlyAttendanceExcel";

const DOW_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export type MonthlyGridData = {
  siteName: string;
  monthLabel: string;
  year: number;
  daysInMonth: number;
  dayNames: string[];
  dates: string[];
  roles: RoleRow[];
  equipment: EquipmentRow[];
  lastUpdatedDay: number;
  siteLogoUrl: string | null;
  pendingDays: number[];
};

export async function fetchMonthlyGridData(
  siteId: string, year: number, month: number ,
  shift: "day" | "night" = "day"
): Promise<MonthlyGridData | null> {
  const supabase = createClient();

  const { data: site } = await supabase.from("sites").select("id, name_ar, name").eq("id", siteId).maybeSingle();
  if (!site) return null;

  const daysInMonth = new Date(year, month, 0).getDate();
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const monthEnd   = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const { data: shifts } = await supabase.from("shifts").select("id, code").in("code", ["SHF-DAY", "SHF-NIGHT"]);
  const shiftCode = shift === "day" ? "SHF-DAY" : "SHF-NIGHT";
  const shiftId = shifts?.find((s) => s.code === shiftCode)?.id ?? "";

  const { data: struct } = await supabase.from("site_structures").select("id").eq("site_id", siteId).maybeSingle();
  let roleDefs: { id: string; name: string; contractual: number }[] = [];
  let equipDefs: { id: string; name: string; contractual: number }[] = [];

  if (struct) {
    const { data: ver } = await supabase
      .from("site_structure_versions")
      .select("id")
      .eq("site_structure_id", struct.id)
      .lte("effective_date", monthEnd)
      .order("effective_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (ver) {
      const { data: lines } = await supabase
        .from("structure_lines")
        .select("required_count, ref_manpower_roles(id, name_ar, display_order)")
        .eq("version_id", ver.id)
        .eq("shift_id", shiftId)
        .order("display_order");

      type LR = { required_count: number; ref_manpower_roles: { id: string; name_ar: string; display_order: number | null } | null };
      roleDefs = ((lines ?? []) as unknown as LR[])
        .filter((l) => l.ref_manpower_roles)
        .sort((a, b) => (a.ref_manpower_roles!.display_order ?? 999) - (b.ref_manpower_roles!.display_order ?? 999))
        .map((l) => ({ id: l.ref_manpower_roles!.id, name: l.ref_manpower_roles!.name_ar, contractual: l.required_count }));
    }
  }

  const { data: equip } = await supabase
    .from("site_equipment")
    .select("contractual_qty, ref_equipment_types(id, name_ar)")
    .eq("site_id", siteId)
    .eq("status", "active");

  type ER = { contractual_qty: number; ref_equipment_types: { id: string; name_ar: string } | null };
  equipDefs = ((equip ?? []) as unknown as ER[])
    .filter((e) => e.ref_equipment_types)
    .map((e) => ({ id: e.ref_equipment_types!.id, name: e.ref_equipment_types!.name_ar, contractual: e.contractual_qty }));

  const { data: attRows } = await supabase
    .from("attendance")
    .select("id, operational_date, attendance_lines(role_id, present_count), attendance_equipment(equipment_type_id, available_qty)")
    .eq("site_id", siteId)
    .eq("shift_id", shiftId)
    .eq("status", "approved")
    .gte("operational_date", monthStart)
    .lte("operational_date", monthEnd);

  const { data: pendingRows } = await supabase
    .from("attendance")
    .select("operational_date")
    .eq("site_id", siteId)
    .eq("shift_id", shiftId)
    .eq("status", "submitted")
    .gte("operational_date", monthStart)
    .lte("operational_date", monthEnd);
  const pendingDays = (pendingRows ?? []).map((r: { operational_date: string }) => parseInt(r.operational_date.split("-")[2], 10));

  type AL = { role_id: string; present_count: number };
  type AE = { equipment_type_id: string; available_qty: number };
  type AR = { operational_date: string; attendance_lines: AL[]; attendance_equipment: AE[] };

  const att = (attRows ?? []) as unknown as AR[];

  const byDay = new Map<number, AR>();
  att.forEach((r) => {
    const day = parseInt(r.operational_date.split("-")[2], 10);
    byDay.set(day, r);
  });

  let lastUpdatedDay = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    if (byDay.has(d)) lastUpdatedDay = d;
  }

  const roles: RoleRow[] = roleDefs.map((rd) => ({
    name: rd.name,
    contractual: rd.contractual,
    dailyPresent: Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const rec = byDay.get(day);
      if (!rec) return null;
      const line = rec.attendance_lines.find((l) => l.role_id === rd.id);
      return line ? line.present_count : 0;
    }),
  }));

  const equipment: EquipmentRow[] = equipDefs.map((ed) => ({
    name: ed.name,
    contractual: ed.contractual,
    dailyAvailable: Array.from({ length: daysInMonth }, (_, i) => {
      const day = i + 1;
      const rec = byDay.get(day);
      if (!rec) return null;
      const line = rec.attendance_equipment.find((e) => e.equipment_type_id === ed.id);
      return line ? line.available_qty : 0;
    }),
  }));

  const dayNames: string[] = [];
  const dates: string[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    dayNames.push(DOW_NAMES[dt.getDay()]);
    dates.push(`${d}-${MONTH_NAMES[month - 1].slice(0, 3)}`);
  }

  return {
    siteName: site.name || site.name_ar,
    monthLabel: MONTH_NAMES[month - 1],
    year,
    daysInMonth,
    dayNames,
    dates,
    roles,
    equipment,
    lastUpdatedDay,
    siteLogoUrl: await fetchSiteLogoForLight(supabase, siteId),
    pendingDays,
  };
}

export async function fetchMonthlyGridDataFullDay(
  siteId: string, year: number, month: number
): Promise<MonthlyGridData | null> {
  const [dayGrid, nightGrid] = await Promise.all([
    fetchMonthlyGridData(siteId, year, month, "day"),
    fetchMonthlyGridData(siteId, year, month, "night"),
  ]);
  if (!dayGrid && !nightGrid) return null;
  const base = dayGrid ?? nightGrid!;

  const roleMap = new Map<string, RoleRow>();
  [dayGrid, nightGrid].forEach((grid) => {
    if (!grid) return;
    grid.roles.forEach((r) => {
      const existing = roleMap.get(r.name);
      if (existing) {
        existing.contractual += r.contractual;
        existing.dailyPresent = existing.dailyPresent.map((v, i) => {
          const other = r.dailyPresent[i];
          if (v === null && other === null) return null;
          return (v ?? 0) + (other ?? 0);
        });
      } else {
        roleMap.set(r.name, { name: r.name, contractual: r.contractual, dailyPresent: [...r.dailyPresent] });
      }
    });
  });

  const supabase = createClient();
  const { data: roleOrder } = await supabase.from("ref_manpower_roles").select("name_ar, display_order");
  const orderMap = new Map((roleOrder ?? []).map((r: { name_ar: string; display_order: number | null }) => [r.name_ar, r.display_order ?? 999]));
  const sortedRoles = Array.from(roleMap.values()).sort(
    (a, b) => (orderMap.get(a.name) ?? 999) - (orderMap.get(b.name) ?? 999)
  );

  const lastUpdatedDay = Math.max(dayGrid?.lastUpdatedDay ?? 0, nightGrid?.lastUpdatedDay ?? 0);
  const pendingDays = Array.from(new Set([...(dayGrid?.pendingDays ?? []), ...(nightGrid?.pendingDays ?? [])])).sort((a, b) => a - b);

  return {
    siteName: base.siteName,
    monthLabel: base.monthLabel,
    year: base.year,
    daysInMonth: base.daysInMonth,
    dayNames: base.dayNames,
    dates: base.dates,
    roles: sortedRoles,
    equipment: dayGrid?.equipment ?? nightGrid?.equipment ?? [],
    lastUpdatedDay,
    siteLogoUrl: base.siteLogoUrl,
    pendingDays,
  };
}
