import type { SupabaseClient } from "@supabase/supabase-js";
import { SCREEN_CATALOG_GROUP,actionCatalogGroups } from "@/lib/access/registryMeta";

export type CapabilityDef = {
  key: string;
  label: string;
  protected?: boolean;
};

export type CapabilityGroup = {
  module: string;
  label: string;
  caps: CapabilityDef[];
};

const BASE_CATALOG: CapabilityGroup[] = [
  SCREEN_CATALOG_GROUP,
  {
    module: "attendance",
    label: "التمام",
    caps: [
      { key: "attendance.card_whatsapp", label: "إرسال كارت التمام (واتساب)" },
      { key: "attendance.card_save", label: "حفظ صورة كارت التمام" },
      { key: "attendance.export_excel", label: "تصدير Excel للتمام" },
      { key: "attendance.view_monthly_sheet", label: "عرض الشيت الشهري الكامل" },
      { key: "attendance.approve", label: "اعتماد التمام", protected: true },
      { key: "attendance.return", label: "رجوع التمام لشركة التشغيل" },
      { key: "attendance.edit_requests", label: "طلبات تعديل التمام", protected: true },
      { key: "attendance.edit_approved", label: "تعديل تمام معتمد مباشرة" },
      { key: "opc.site_manager_screens", label: "شاشات مدير الموقع لشركة التشغيل (التمام الشهري ومراجعته وتعديله، الحوادث، النظرة العامة)", protected: true },
    ],
  },
  {
    module: "daily_report",
    label: "التقرير اليومي",
    caps: [
      { key: "daily_report.export", label: "تصدير التقرير اليومي (Excel/Word)" },
      { key: "daily_report.send_email", label: "تنزيل التقرير اليومي" },
      { key: "daily_report.defaults_write", label: "حفظ «بيانات التقرير الافتراضية»", protected: true },
    ],
  },
  {
    module: "daily_events",
    label: "الأحداث اليومية",
    caps: [
      { key: "daily_events.reclassify", label: "تصنيف الحدث على الكارت" },
      { key: "daily_events.place", label: "تحديد مكان الحدث على الكارت" },
      { key: "daily_events.status", label: "تغيير حالة الحدث (تم/معلّق)" },
      { key: "daily_events.edit", label: "تعديل الحدث" },
      { key: "daily_events.delete", label: "حذف الحدث" },
    ],
  },
  {
    module: "incident",
    label: "الحوادث",
    caps: [
      { key: "incident.export", label: "تصدير الحادث (PDF/Word)" },
      { key: "incident.escalate", label: "رفع الحادث للإدارة العليا" },
    ],
  },
  {
    module: "monthly_report",
    label: "التقرير الشهري",
    caps: [
      { key: "monthly_report.review", label: "مراجعة واعتماد التقرير الشهري (الإدارة العليا)", protected: true },
      { key: "monthly_report.opc_edit", label: "إعداد التقرير الشهري ورفعه للمراجعة (شركة التشغيل)" },
      { key: "monthly_report.opc_slides", label: "تنظيم شرايح التقرير الشهري — إضافة/ترتيب/حذف (شركة التشغيل — يؤثر على كل المواقع)" },
    ],
  },
  {
    module: "deployment_points",
    label: "نقاط الانتشار",
    caps: [
      { key: "deployment_points.manage", label: "إضافة/تعديل نقاط الانتشار", protected: true },
    ],
  },
  {
    module: "contracts",
    label: "العقود",
    caps: [
      { key: "contracts.manage", label: "إدخال بيانات العقود (القيم والمستحقات)" },
    ],
  },
];

export const CAPABILITY_CATALOG: CapabilityGroup[] = (() => {
  const groups = BASE_CATALOG.map((g) => ({ ...g, caps: [...g.caps] }));
  for (const ag of actionCatalogGroups()) {
    const hit = groups.find((g) => g.module === ag.module);
    if (hit) hit.caps.push(...ag.caps);
    else groups.push({ module: ag.module, label: ag.label, caps: ag.caps });
  }
  return groups;
})();

export const ALL_CAPABILITY_KEYS: string[] = CAPABILITY_CATALOG.flatMap((g) =>
  g.caps.map((c) => c.key)
);

export type CapState = "off" | "site" | "global";

export async function fetchUserCapabilityRows(
  supabase: SupabaseClient,
  userId: string
): Promise<{ key: string; siteId: string | null }[]> {
  const { data } = await supabase
    .from("user_capabilities")
    .select("capability_key, site_id")
    .eq("user_id", userId)
    .eq("enabled", true);
  return (data ?? []).map((r) => ({
    key: r.capability_key as string,
    siteId: (r.site_id as string | null) ?? null,
  }));
}

export function capStateFor(
  rows: { key: string; siteId: string | null }[],
  key: string,
  siteId: string
): CapState {
  if (rows.some((r) => r.key === key && r.siteId === null)) return "global";
  if (rows.some((r) => r.key === key && r.siteId === siteId)) return "site";
  return "off";
}

export type CapScope = "off" | "sites" | "global";

export function scopeFor(
  rows: { key: string; siteId: string | null }[],
  key: string
): { scope: CapScope; siteIds: string[] } {
  const forKey = rows.filter((r) => r.key === key);
  if (forKey.some((r) => r.siteId === null)) return { scope: "global", siteIds: [] };
  const siteIds = forKey.map((r) => r.siteId).filter((x): x is string => !!x);
  return siteIds.length ? { scope: "sites", siteIds } : { scope: "off", siteIds: [] };
}

export async function setCapabilityScope(
  supabase: SupabaseClient,
  userId: string,
  key: string,
  scope: CapScope,
  siteIds: string[],
  grantedBy?: string
): Promise<{ error: string | null }> {
  await supabase.from("user_capabilities").delete().eq("user_id", userId).eq("capability_key", key);
  const gb = grantedBy ?? null;
  let rows: Record<string, unknown>[] = [];
  if (scope === "global") {
    rows = [{ user_id: userId, capability_key: key, site_id: null, enabled: true, granted_by: gb }];
  } else if (scope === "sites") {
    rows = siteIds.map((sid) => ({ user_id: userId, capability_key: key, site_id: sid, enabled: true, granted_by: gb }));
  }
  if (rows.length === 0) return { error: null };
  const { error } = await supabase.from("user_capabilities").insert(rows);
  return { error: error?.message ?? null };
}

export async function setUserCapabilityState(
  supabase: SupabaseClient,
  userId: string,
  key: string,
  state: CapState,
  siteId: string,
  grantedBy?: string
): Promise<{ error: string | null }> {
  const gb = grantedBy ?? null;
  if (state === "off") {
    const { error } = await supabase
      .from("user_capabilities")
      .delete()
      .eq("user_id", userId)
      .eq("capability_key", key)
      .or(`site_id.eq.${siteId},site_id.is.null`);
    return { error: error?.message ?? null };
  }
  if (state === "site") {
    await supabase.from("user_capabilities").delete()
      .eq("user_id", userId).eq("capability_key", key).is("site_id", null);
    const { error } = await supabase.from("user_capabilities").upsert(
      { user_id: userId, capability_key: key, site_id: siteId, enabled: true, granted_by: gb },
      { onConflict: "user_id,capability_key,site_id" }
    );
    return { error: error?.message ?? null };
  }
  await supabase.from("user_capabilities").delete()
    .eq("user_id", userId).eq("capability_key", key);
  const { error } = await supabase.from("user_capabilities").insert(
    { user_id: userId, capability_key: key, site_id: null, enabled: true, granted_by: gb }
  );
  return { error: error?.message ?? null };
}
