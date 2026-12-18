export type AccessMeta = { key: string; label: string; module: string; moduleLabel: string };

export const SCREEN_META: AccessMeta[] = [
  { key: "attendance.view", label: "التمام", module: "attendance", moduleLabel: "التمام" },
  { key: "attendance.monthly_page", label: "التمام الشهري", module: "attendance", moduleLabel: "التمام" },
  { key: "attendance.edit_requests_page", label: "طلبات تعديل التمام", module: "attendance", moduleLabel: "التمام" },
  { key: "daily_events.view", label: "الأحداث اليومية", module: "daily_events", moduleLabel: "الأحداث اليومية" },
  { key: "daily_report.view", label: "التقرير اليومي", module: "daily_report", moduleLabel: "التقرير اليومي" },
  { key: "incidents.view", label: "الحوادث", module: "incidents", moduleLabel: "الحوادث" },
  { key: "monthly_report.view", label: "التقرير الشهري", module: "monthly_report", moduleLabel: "التقرير الشهري" },
  { key: "monthly_report.review_page", label: "مراجعة التقرير الشهري", module: "monthly_report", moduleLabel: "التقرير الشهري" },
  { key: "training.view", label: "التدريب", module: "training", moduleLabel: "التدريب" },
  { key: "insights.view", label: "الداشبورد الحي والنظرة العامة", module: "insights", moduleLabel: "الإدارة العليا" },
  { key: "report.view", label: "التقرير", module: "insights", moduleLabel: "الإدارة العليا" },
  { key: "structure.view", label: "الهيكل التنظيمي", module: "insights", moduleLabel: "الإدارة العليا" },
  { key: "contracts.view", label: "العقود", module: "contracts", moduleLabel: "العقود" },
];

export const ACTION_META: AccessMeta[] = [
  { key: "attendance.tm_control", label: "التحكم في التمام من الإدارة العليا (إعادة فتح، اعتماد استثنائي)", module: "attendance", moduleLabel: "التمام" },
  { key: "incidents.tm_control", label: "اتخاذ القرار في الحوادث المرفوعة للإدارة العليا", module: "incident", moduleLabel: "الحوادث" },
  { key: "training.create", label: "تسجيل جلسة تدريب", module: "training", moduleLabel: "التدريب" },
  { key: "training.edit", label: "تعديل جلسة تدريب", module: "training", moduleLabel: "التدريب" },
  { key: "training.delete", label: "حذف جلسة تدريب", module: "training", moduleLabel: "التدريب" },
  { key: "training.export", label: "تصدير تقرير نجاح التدريب (PDF)", module: "training", moduleLabel: "التدريب" },
  { key: "daily_events.create", label: "تسجيل حدث جديد", module: "daily_events", moduleLabel: "الأحداث اليومية" },
  { key: "incident.create", label: "تسجيل بلاغ حادث", module: "incident", moduleLabel: "الحوادث" },
  { key: "attendance.backfill", label: "تسجيل تمام يوم سابق أو شهري كامل", module: "attendance", moduleLabel: "التمام" },
  { key: "queries.view", label: "فتح الاستفسارات وقراءتها", module: "queries", moduleLabel: "الاستفسارات" },
  { key: "queries.send", label: "إرسال استفسار أو رد", module: "queries", moduleLabel: "الاستفسارات" },
  { key: "insights.panel_attendance", label: "الدخول للوحة التمام", module: "insights", moduleLabel: "الداشبورد الحي — اللوحات" },
  { key: "insights.panel_incidents", label: "الدخول للوحة الحوادث", module: "insights", moduleLabel: "الداشبورد الحي — اللوحات" },
  { key: "insights.panel_events", label: "الدخول للوحة الأحداث", module: "insights", moduleLabel: "الداشبورد الحي — اللوحات" },
  { key: "insights.panel_report", label: "الدخول للوحة التقرير", module: "insights", moduleLabel: "الداشبورد الحي — اللوحات" },
  { key: "settings.report_sheets", label: "شيتات التقرير وأعمدتها", module: "settings", moduleLabel: "الإعدادات" },
  { key: "settings.report_defaults", label: "القيم الافتراضية للتقرير والحوادث", module: "settings", moduleLabel: "الإعدادات" },
  { key: "settings.deployment_points", label: "نقاط الانتشار (من الإعدادات)", module: "settings", moduleLabel: "الإعدادات" },
];

export const SCREEN_CATALOG_GROUP = {
  module: "screens",
  label: "الشاشات — ما يظهر للشخص",
  caps: SCREEN_META.map((s) => ({ key: s.key, label: s.label })),
};

export function actionCatalogGroups(): { module: string; label: string; caps: { key: string; label: string }[] }[] {
  const out = new Map<string, { module: string; label: string; caps: { key: string; label: string }[] }>();
  for (const a of ACTION_META) {
    if (!out.has(a.module)) out.set(a.module, { module: a.module, label: a.moduleLabel, caps: [] });
    out.get(a.module)!.caps.push({ key: a.key, label: a.label });
  }
  return Array.from(out.values());
}
