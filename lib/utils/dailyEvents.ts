import type { SupabaseClient } from "@supabase/supabase-js";
import { AlertTriangle,Wrench,Search,Car,Building2,GraduationCap,Trophy,type LucideIcon } from "lucide-react";
import { compressImage } from "@/lib/utils/image";

export { compressImage };

export type TextFieldMode = "fixed" | "multi";
export type PersonFieldMode = "account" | "fixed" | "multi";

export type SiteReportCategoryDefault = {
  report_category_id: string;
  responsibility_mode: TextFieldMode;
  responsibility_text: string | null;
  action_mode: TextFieldMode;
  action_taken: string | null;
  reporter_mode: PersonFieldMode;
  reporter_id: string | null;
  operator_id: string | null;
  reporter_text: string | null;
  receiver_mode: PersonFieldMode;
  receiver_id: string | null;
  receiver_text: string | null;
};

export const EMPTY_CATEGORY_DEFAULT: Omit<SiteReportCategoryDefault, "report_category_id"> = {
  responsibility_mode: "fixed", responsibility_text: null,
  action_mode: "fixed", action_taken: null,
  reporter_mode: "account", reporter_id: null, operator_id: null, reporter_text: null,
  receiver_mode: "account", receiver_id: null, receiver_text: null,
};

const CATEGORY_DEFAULT_COLUMNS =
  "report_category_id, responsibility_mode, responsibility_text, action_mode, action_taken, " +
  "reporter_mode, reporter_id, operator_id, reporter_text, receiver_mode, receiver_id, receiver_text";

export async function fetchSiteReportCategoryDefaults(
  supabase: SupabaseClient,
  siteId: string
): Promise<SiteReportCategoryDefault[]> {
  const { data } = await supabase
    .from("site_report_category_defaults")
    .select(CATEGORY_DEFAULT_COLUMNS)
    .eq("site_id", siteId);
  return (data ?? []) as unknown as SiteReportCategoryDefault[];
}

export async function fetchSiteReportCategoryDefault(
  supabase: SupabaseClient,
  siteId: string,
  categoryId: string
): Promise<SiteReportCategoryDefault | null> {
  const { data } = await supabase
    .from("site_report_category_defaults")
    .select(CATEGORY_DEFAULT_COLUMNS)
    .eq("site_id", siteId)
    .eq("report_category_id", categoryId)
    .maybeSingle();
  return data as unknown as SiteReportCategoryDefault | null;
}

export async function saveSiteReportCategoryDefaults(
  supabase: SupabaseClient,
  siteId: string,
  categoryId: string,
  values: Omit<SiteReportCategoryDefault, "report_category_id">,
  userId: string | null
) {
  return supabase
    .from("site_report_category_defaults")
    .upsert(
      { site_id: siteId, report_category_id: categoryId, ...values, updated_at: new Date().toISOString(), updated_by: userId },
      { onConflict: "site_id,report_category_id" }
    );
}

export type CategoryDefaultFieldKey = "responsibility" | "action" | "reporter" | "receiver";

export type CategoryDefaultOption = {
  id: string;
  report_category_id: string;
  field_key: CategoryDefaultFieldKey;
  value_text: string;
  display_order: number;
};

export async function fetchSiteReportCategoryDefaultOptions(
  supabase: SupabaseClient,
  siteId: string
): Promise<CategoryDefaultOption[]> {
  const { data } = await supabase
    .from("site_report_category_default_options")
    .select("id, report_category_id, field_key, value_text, display_order")
    .eq("site_id", siteId)
    .order("display_order", { ascending: true });
  return (data ?? []) as unknown as CategoryDefaultOption[];
}

export type CategoryOptionsByField = Record<CategoryDefaultFieldKey, string[]>;
export const EMPTY_CATEGORY_OPTIONS: CategoryOptionsByField = { responsibility: [], action: [], reporter: [], receiver: [] };

export async function fetchCategoryDefaultOptionsFor(
  supabase: SupabaseClient,
  siteId: string,
  categoryId: string
): Promise<CategoryOptionsByField> {
  const { data } = await supabase
    .from("site_report_category_default_options")
    .select("field_key, value_text")
    .eq("site_id", siteId)
    .eq("report_category_id", categoryId)
    .order("display_order", { ascending: true });
  const result: CategoryOptionsByField = { responsibility: [], action: [], reporter: [], receiver: [] };
  ((data ?? []) as { field_key: CategoryDefaultFieldKey; value_text: string }[]).forEach((o) => {
    result[o.field_key].push(o.value_text);
  });
  return result;
}

export async function replaceCategoryDefaultOptions(
  supabase: SupabaseClient,
  siteId: string,
  categoryId: string,
  fieldKey: CategoryDefaultFieldKey,
  values: string[]
) {
  await supabase
    .from("site_report_category_default_options")
    .delete()
    .eq("site_id", siteId)
    .eq("report_category_id", categoryId)
    .eq("field_key", fieldKey);
  const cleaned = values.map((v) => v.trim()).filter(Boolean);
  if (cleaned.length === 0) return;
  const rows = cleaned.map((value_text, i) => ({
    site_id: siteId, report_category_id: categoryId, field_key: fieldKey, value_text, display_order: i,
  }));
  await supabase.from("site_report_category_default_options").insert(rows);
}

export type ResolvedAutoFill = {
  responsibility_text: string | null;
  action_taken: string | null;
  reporter_id: string | null;
  operator_id: string | null;
  reporter_text: string | null;
  receiver_id: string | null;
  receiver_text: string | null;
};

export function resolveAutoFillDefaults(def: SiteReportCategoryDefault | null): ResolvedAutoFill {
  return {
    responsibility_text: def?.responsibility_mode === "fixed" ? def.responsibility_text : null,
    action_taken: def?.action_mode === "fixed" ? def.action_taken : null,
    reporter_id: def?.reporter_mode === "account" ? def.reporter_id : null,
    operator_id: def?.reporter_mode === "account" ? def.operator_id : null,
    reporter_text: def?.reporter_mode === "fixed" ? def.reporter_text : null,
    receiver_id: def?.receiver_mode === "account" ? def.receiver_id : null,
    receiver_text: def?.receiver_mode === "fixed" ? def.receiver_text : null,
  };
}

export type SectionKind = "log" | "counter";

export type ReportCategory = {
  id: string;
  code: string;
  name: string;
  name_ar: string;
  section_kind: SectionKind;
  display_order: number;
  site_id: string | null;
  export_target: "daily_report" | "operations" | "none";
};

export type EntryStatus = "DONE" | "HOLD" | "Pending";

export type DailyReportEntry = {
  id: string;
  daily_report_id: string;
  report_category_id: string;
  section_kind: SectionKind;
  seq_no: number | null;
  entry_time: string | null;
  location_free: string | null;
  location_point_id: string | null;
  location_unit: string | null;
  location_building: string | null;
  description: string | null;
  responsibility_id: string | null;
  responsibility_text: string | null;
  action_taken: string | null;
  reporter_id: string | null;
  operator_id: string | null;
  reporter_text: string | null;
  receiver_id: string | null;
  receiver_text: string | null;
  entry_status: EntryStatus | null;
  counter_payload: Record<string, number> | null;
  custom_fields: Record<string, unknown> | null;
  included_in_report: boolean;
  is_achievement: boolean;
  created_at: string;
};

export const COUNTER_FIELDS: Record<string, { key: string; label: string }[]> = {
  car_counter: [
    { key: "main_parking", label: "الباركينج الرئيسي" },
    { key: "total_cars", label: "إجمالي السيارات" },
  ],
  units_under_finishing: [
    { key: "labor_count", label: "عدد العمالة" },
    { key: "units_count", label: "عدد الوحدات تحت التشطيب" },
  ],
};

export function counterFieldsFor(code: string): { key: string; label: string }[] {
  return COUNTER_FIELDS[code] ?? [{ key: "value", label: "القيمة" }];
}

export type FieldType =
  | "text" | "textarea" | "number" | "select" | "date"
  | "time" | "checkbox" | "status" | "photos";

export type FieldOption = string | { value: string; label: string };

export type CategoryField = {
  id: string;
  category_id: string;
  field_key: string;
  label_ar: string;
  field_type: FieldType;
  options: FieldOption[] | null;
  color: string | null;
  required: boolean;
  display_order: number;
  monthly_aggregation: "sum" | "last";
  group_id: string | null;
};

export function normalizeFieldOptions(options: FieldOption[] | null | undefined): { value: string; label: string }[] {
  return (options ?? []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
}

export async function fetchCategoryFields(
  supabase: SupabaseClient,
  categoryId: string
): Promise<CategoryField[]> {
  const { data } = await supabase
    .from("report_category_fields")
    .select("id, category_id, field_key, label_ar, field_type, options, color, required, display_order, monthly_aggregation, group_id")
    .eq("category_id", categoryId)
    .eq("status", "active")
    .order("display_order");
  return (data ?? []) as CategoryField[];
}

export async function fetchAllCategoryFields(
  supabase: SupabaseClient,
  categoryIds: string[]
): Promise<Record<string, CategoryField[]>> {
  if (categoryIds.length === 0) return {};
  const { data } = await supabase
    .from("report_category_fields")
    .select("id, category_id, field_key, label_ar, field_type, options, color, required, display_order, monthly_aggregation, group_id")
    .in("category_id", categoryIds)
    .eq("status", "active")
    .order("display_order");
  const map: Record<string, CategoryField[]> = {};
  ((data ?? []) as CategoryField[]).forEach((f) => {
    if (!map[f.category_id]) map[f.category_id] = [];
    map[f.category_id].push(f);
  });
  return map;
}

export const CATEGORY_LUCIDE_ICON: Record<string, LucideIcon> = {
  client_complaints: AlertTriangle,
  daily_damaged: Wrench,
  lost_found: Search,
  car_counter: Car,
  units_under_finishing: Building2,
  training_sessions: GraduationCap,
  notable_achievements: Trophy,
};

export function categoryIconFor(code: string): LucideIcon {
  return CATEGORY_LUCIDE_ICON[code] ?? AlertTriangle;
}

export async function getCurrentAppUserId(supabase: SupabaseClient): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("users")
    .select("id")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  return data?.id ?? null;
}

export async function fetchReportCategories(
  supabase: SupabaseClient,
  siteId: string
): Promise<ReportCategory[]> {
  const { data, error } = await supabase
    .from("ref_report_categories")
    .select("id, code, name, name_ar, section_kind, display_order, site_id, export_target")
    .eq("status", "active")
    .eq("site_id", siteId)
    .order("display_order");

  if (error || !data) return [];
  return (data as unknown[] as (Omit<ReportCategory, "export_target"> & { export_target: string | null })[])
    .map((c) => ({ ...c, export_target: (c.export_target ?? "none") as ReportCategory["export_target"] }));
}

export async function findOrCreateDailyReport(
  supabase: SupabaseClient,
  siteId: string,
  operationalDate: string
): Promise<{ id: string; status: string } | null> {
  const { data: existing } = await supabase
    .from("daily_reports")
    .select("id, status")
    .eq("site_id", siteId)
    .eq("operational_date", operationalDate)
    .maybeSingle();

  if (existing) return existing;

  const { data: lastReport } = await supabase
    .from("daily_reports")
    .select("code")
    .like("code", "DR-%")
    .order("code", { ascending: false })
    .limit(1)
    .maybeSingle();

  let next = 1;
  if (lastReport?.code) {
    const m = String(lastReport.code).match(/(\d+)$/);
    if (m) next = parseInt(m[1], 10) + 1;
  }
  const code = `DR-${String(next).padStart(6, "0")}`;

  const { data: created, error } = await supabase
    .from("daily_reports")
    .insert({
      code,
      site_id: siteId,
      operational_date: operationalDate,
      status: "draft",
    })
    .select("id, status")
    .single();

  if (error || !created) return null;
  return created;
}

export async function markDailyReportSent(
  supabase: SupabaseClient,
  siteId: string,
  operationalDate: string
): Promise<void> {
  const report = await findOrCreateDailyReport(supabase, siteId, operationalDate);
  if (report?.id) {
    await supabase.from("daily_reports").update({ status: "sent" }).eq("id", report.id);
  }
}

export async function uploadEventPhoto(
  supabase: SupabaseClient,
  file: File
): Promise<string | null> {
  const compressed = await compressImage(file);
  const ext = "jpg";
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("daily-event-photos").upload(path, compressed);
  if (error) return null;
  const { data } = supabase.storage.from("daily-event-photos").getPublicUrl(path);
  return data.publicUrl;
}

export async function attachPhotosToEntry(
  supabase: SupabaseClient,
  entryId: string,
  urls: string[],
  createdBy: string | null
) {
  if (urls.length === 0) return;
  const { error } = await supabase.from("attachments").insert(
    urls.map((url, i) => ({
      code: `ATT-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      entity_type: "daily_report_entry",
      entity_id: entryId,
      file_url: url,
      created_by: createdBy,
    }))
  );
  if (error) {
    // eslint-disable-next-line no-console
    console.error("attachPhotosToEntry failed:", error.message);
  }
}

export type EventPhoto = { id: string; url: string; includeInReport: boolean };

export type NewEntryRow = DailyReportEntry & {
  categoryName: string;
  categoryCode: string;
  photos: EventPhoto[];
  reporterName: string;
  reporterNameEn: string;
};

export type EntryEditPatch = {
  id: string;
  description: string | null;
  counterPayload: Record<string, number> | null;
  addedPhotoUrls: string[];
};

export async function getCurrentAppUser(
  supabase: SupabaseClient
): Promise<{ id: string; nameAr: string; nameEn: string } | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("users")
    .select("id, full_name_ar, full_name")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id as string,
    nameAr: (data.full_name_ar as string | null) ?? "—",
    nameEn: (data.full_name as string | null) || (data.full_name_ar as string | null) || "—",
  };
}

export async function fetchAttachmentsForEntries(
  supabase: SupabaseClient,
  entryIds: string[]
): Promise<Record<string, EventPhoto[]>> {
  if (entryIds.length === 0) return {};
  const { data } = await supabase
    .from("attachments")
    .select("id, entity_id, file_url, include_in_report")
    .eq("entity_type", "daily_report_entry")
    .in("entity_id", entryIds)
    .order("created_at", { ascending: true });

  const map: Record<string, EventPhoto[]> = {};
  (data ?? []).forEach((a: { id: string; entity_id: string; file_url: string; include_in_report: boolean }) => {
    if (!map[a.entity_id]) map[a.entity_id] = [];
    map[a.entity_id].push({ id: a.id, url: a.file_url, includeInReport: a.include_in_report });
  });
  return map;
}

export async function getLastSeenAt(
  supabase: SupabaseClient,
  userId: string,
  siteId: string
): Promise<string | null> {
  const { data } = await supabase
    .from("daily_event_seen_state")
    .select("last_seen_at")
    .eq("user_id", userId)
    .eq("site_id", siteId)
    .maybeSingle();
  return data?.last_seen_at ?? null;
}

export async function markSeenNow(supabase: SupabaseClient, userId: string, siteId: string) {
  await supabase
    .from("daily_event_seen_state")
    .upsert({ user_id: userId, site_id: siteId, last_seen_at: new Date().toISOString() }, { onConflict: "user_id,site_id" });
}

export function entryStatusColor(status: string | null | undefined): { bg: string; fg: string } | null {
  if (status === "DONE") return { bg: "bg-emerald-50", fg: "text-emerald-600" };
  if (status === "HOLD") return { bg: "bg-red-50", fg: "text-red-600" };
  return null;
}

export function statusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "draft":
      return { label: "مسودة", className: "bg-amber-50 text-amber-600" };
    case "submitted":
      return { label: "مُرسل", className: "bg-blue-50 text-blue-600" };
    case "reviewed":
      return { label: "قيد المراجعة", className: "bg-blue-50 text-blue-600" };
    case "approved":
      return { label: "معتمد", className: "bg-emerald-50 text-emerald-600" };
    case "exported":
    case "sent":
      return { label: "مُرسل", className: "bg-emerald-50 text-emerald-600" };
    case "archived":
      return { label: "مؤرشف", className: "bg-gray-100 text-gray-500" };
    default:
      return { label: status, className: "bg-gray-100 text-gray-500" };
  }
}
