import { createClient } from "@/lib/supabase/client";
import { fetchMonthlyGridData } from "@/lib/utils/fetchMonthlyGridData";

export type YM = { year: number; month: number };
export const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const monthKey = (m: YM) => `${m.year}-${String(m.month).padStart(2, "0")}`;
export function monthsAgo(n: number): YM {
  const d = new Date();
  const x = new Date(d.getFullYear(), d.getMonth() - n, 1);
  return { year: x.getFullYear(), month: x.getMonth() + 1 };
}

export type MonthReview = { id: string; siteId: string; period: string; reviewer: string | null; at: string };
export const reviewKey = (siteId: string, period: string) => `${siteId}|${period}`;

export async function fetchMonthReviews(siteIds: string[]): Promise<Record<string, MonthReview>> {
  if (!siteIds.length) return {};
  const { data } = await createClient().from("attendance_month_reviews").select("id, site_id, period_month, reviewer_name, reviewed_at").in("site_id", siteIds);
  const out: Record<string, MonthReview> = {};
  ((data ?? []) as { id: string; site_id: string; period_month: string; reviewer_name: string | null; reviewed_at: string }[]).forEach((r) => {
    out[reviewKey(r.site_id, r.period_month)] = { id: r.id, siteId: r.site_id, period: r.period_month, reviewer: r.reviewer_name, at: r.reviewed_at };
  });
  return out;
}

export async function markMonthReviewed(siteId: string, period: string): Promise<string | null> {
  const { error } = await createClient().from("attendance_month_reviews").insert({ site_id: siteId, period_month: period });
  return error && error.code !== "23505" ? "تعذّر تسجيل المراجعة" : null;
}

export async function unmarkMonthReviewed(id: string): Promise<string | null> {
  const { error } = await createClient().from("attendance_month_reviews").delete().eq("id", id);
  return error ? "تعذّر التراجع عن المراجعة" : null;
}

export type OpenShift = { day: number; shift: "day" | "night"; kind: "pending" | "missing" };
export type RoleTotal = { name: string; full: number; present: number };
export type EquipTotal = { name: string; full: number; available: number };
export type MonthSummary = { expected: number; approved: number; pending: number; missing: number; present: number; full: number; pct: number | null; open: OpenShift[]; roles: RoleTotal[]; equipment: EquipTotal[]; fullShifts: number };

export async function fetchMonthSummary(siteId: string, m: YM): Promise<MonthSummary> {
  const grids = await Promise.all((["day", "night"] as const).map(async (shift) => ({ shift, g: await fetchMonthlyGridData(siteId, m.year, m.month, shift) })));
  const s: MonthSummary = { expected: 0, approved: 0, pending: 0, missing: 0, present: 0, full: 0, pct: null, open: [], roles: [], equipment: [], fullShifts: 0 };
  const roles = new Map<string, RoleTotal>();
  for (const { shift, g } of grids) {
    if (!g) continue;
    const contractual = g.roles.reduce((a, r) => a + r.contractual, 0);
    if (contractual <= 0) continue;
    const pending = new Set(g.pendingDays);
    s.full += contractual * g.daysInMonth;
    if (!s.equipment.length) {
      s.equipment = g.equipment.map((e) => ({ name: e.name, full: e.contractual * g.daysInMonth, available: e.dailyAvailable.reduce<number>((a, v) => a + (v ?? 0), 0) }));
    }
    for (const r of g.roles) {
      const t = roles.get(r.name) ?? { name: r.name, full: 0, present: 0 };
      t.full += r.contractual * g.daysInMonth;
      t.present += r.dailyPresent.reduce<number>((a, v) => a + (v ?? 0), 0);
      roles.set(r.name, t);
    }
    for (let i = 0; i < g.daysInMonth; i++) {
      s.expected++;
      if (g.roles.some((r) => r.dailyPresent[i] !== null)) {
        s.approved++;
        const here = g.roles.reduce((a, r) => a + (r.dailyPresent[i] ?? 0), 0);
        s.present += here;
        if (here >= contractual) s.fullShifts++;
      } else {
        const kind = pending.has(i + 1) ? "pending" : "missing";
        s[kind]++;
        s.open.push({ day: i + 1, shift, kind });
      }
    }
  }
  s.open.sort((a, b) => a.day - b.day);
  s.pct = s.full > 0 ? Math.round((s.present / s.full) * 100) : null;
  const { data: order } = await createClient().from("ref_manpower_roles").select("name_ar, display_order");
  const rank = new Map(((order ?? []) as { name_ar: string; display_order: number | null }[]).map((r) => [r.name_ar, r.display_order ?? 999]));
  s.roles = Array.from(roles.values()).sort((a, b) => (rank.get(a.name) ?? 999) - (rank.get(b.name) ?? 999));
  return s;
}
