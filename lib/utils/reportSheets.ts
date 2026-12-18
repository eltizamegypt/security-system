import type { SupabaseClient } from "@supabase/supabase-js";

export type SectionKind = "log" | "counter";

export type FieldType =
  | "text" | "textarea" | "number" | "date" | "time"
  | "select" | "checkbox" | "status" | "photos";

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "نص",
  textarea: "نص طويل",
  number: "رقم",
  date: "تاريخ",
  time: "وقت",
  select: "قائمة اختيار",
  checkbox: "صح / خطأ",
  status: "حالة ملوّنة",
  photos: "صور",
};

export const SHEET_COLORS: { key: string; hex: string; label: string }[] = [
  { key: "navy", hex: "#13182B", label: "كحلي" },
  { key: "sky", hex: "#7EC6EE", label: "سماوي" },
  { key: "lime", hex: "#CEDA51", label: "ليموني" },
  { key: "amber", hex: "#F59E0B", label: "برتقالي" },
  { key: "green", hex: "#22C55E", label: "أخضر" },
  { key: "blue", hex: "#3B82F6", label: "أزرق" },
  { key: "red", hex: "#EF4444", label: "أحمر" },
  { key: "purple", hex: "#A78BFA", label: "بنفسجي" },
  { key: "gray", hex: "#6B7280", label: "رمادي" },
];

export function colorHex(c: string | null | undefined): string {
  if (!c) return "#6B7280";
  if (c.startsWith("#")) return c;
  return SHEET_COLORS.find((x) => x.key === c)?.hex ?? "#6B7280";
}

export type SheetGroup = {
  id: string;
  category_id: string;
  label_ar: string;
  color: string | null;
  display_order: number;
};

export type SheetField = {
  id: string;
  category_id: string;
  group_id: string | null;
  field_key: string;
  label_ar: string;
  field_type: FieldType;
  color: string | null;
  required: boolean;
  options: string[] | null;
  monthly_aggregation: string | null;
  display_order: number;
};

export type Sheet = {
  id: string;
  code: string;
  name_ar: string;
  section_kind: SectionKind;
  is_system: boolean;
  site_id: string | null;
  display_order: number;
  groups: SheetGroup[];
  fields: SheetField[];
};

export type SiteLite = { id: string; name: string };

export async function fetchSitesLite(supabase: SupabaseClient): Promise<SiteLite[]> {
  const { data } = await supabase
    .from("sites")
    .select("id, name_ar")
    .eq("status", "active")
    .order("name_ar");
  return (data ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
}

export async function fetchSheetsForSite(supabase: SupabaseClient, siteId: string): Promise<Sheet[]> {
  const { data: cats } = await supabase
    .from("ref_report_categories")
    .select("id, code, name_ar, section_kind, is_system, site_id, display_order")
    .eq("status", "active")
    .eq("site_id", siteId)
    .order("display_order");

  const catRows = (cats ?? []) as Omit<Sheet, "groups" | "fields">[];
  if (catRows.length === 0) return [];
  const ids = catRows.map((c) => c.id);

  const [groupsRes, fieldsRes] = await Promise.all([
    supabase.from("report_category_field_groups")
      .select("id, category_id, label_ar, color, display_order")
      .in("category_id", ids).eq("status", "active").order("display_order"),
    supabase.from("report_category_fields")
      .select("id, category_id, group_id, field_key, label_ar, field_type, color, required, options, monthly_aggregation, display_order")
      .in("category_id", ids).eq("status", "active").order("display_order"),
  ]);

  const groups = (groupsRes.data ?? []) as SheetGroup[];
  const fields = ((fieldsRes.data ?? []) as (Omit<SheetField, "options"> & { options: unknown })[]).map((f) => ({
    ...f,
    options: Array.isArray(f.options) ? (f.options as string[]) : null,
  })) as SheetField[];

  return catRows.map((c) => ({
    ...c,
    groups: groups.filter((g) => g.category_id === c.id),
    fields: fields.filter((f) => f.category_id === c.id),
  }));
}

function slug(label: string): string {
  return (
    label.trim().toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40) ||
    `f_${Date.now().toString(36)}`
  );
}

export async function addSheet(
  supabase: SupabaseClient,
  siteId: string,
  name_ar: string,
  section_kind: SectionKind,
): Promise<{ error: string | null }> {
  const code = `${slug(name_ar)}_${Date.now().toString(36)}`;
  const { data: maxRow } = await supabase
    .from("ref_report_categories").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
  const nextOrder = ((maxRow?.display_order as number | undefined) ?? 0) + 1;
  const { error } = await supabase.from("ref_report_categories").insert({
    code, name: name_ar, name_ar, section_kind, is_system: false, site_id: siteId, status: "active", display_order: nextOrder,
  });
  return { error: error?.message ?? null };
}

export async function renameSheet(supabase: SupabaseClient, id: string, name_ar: string) {
  return supabase.from("ref_report_categories").update({ name: name_ar, name_ar }).eq("id", id);
}

export async function archiveSheet(supabase: SupabaseClient, id: string) {
  return supabase.from("ref_report_categories").update({ status: "archived" }).eq("id", id);
}

export async function addGroup(supabase: SupabaseClient, categoryId: string, label_ar: string, color: string, order: number) {
  return supabase.from("report_category_field_groups").insert({ category_id: categoryId, label_ar, color, display_order: order });
}
export async function updateGroup(supabase: SupabaseClient, id: string, patch: Partial<Pick<SheetGroup, "label_ar" | "color" | "display_order">>) {
  return supabase.from("report_category_field_groups").update(patch).eq("id", id);
}
export async function archiveGroup(supabase: SupabaseClient, id: string) {
  await supabase.from("report_category_fields").update({ group_id: null }).eq("group_id", id);
  return supabase.from("report_category_field_groups").update({ status: "archived" }).eq("id", id);
}

export async function addField(
  supabase: SupabaseClient,
  categoryId: string,
  patch: Partial<SheetField> & { label_ar: string; field_type: FieldType },
  order: number,
) {
  const key = patch.field_key || slug(patch.label_ar);
  return supabase.from("report_category_fields").insert({
    category_id: categoryId,
    code: `${key}__${Date.now().toString(36)}`,
    group_id: patch.group_id ?? null,
    field_key: key,
    label_ar: patch.label_ar,
    field_type: patch.field_type,
    color: patch.color ?? null,
    required: patch.required ?? false,
    options: patch.options ?? null,
    monthly_aggregation: patch.monthly_aggregation ?? "sum",
    display_order: order,
    status: "active",
  });
}
export async function updateField(supabase: SupabaseClient, id: string, patch: Partial<SheetField>) {
  return supabase.from("report_category_fields").update(patch).eq("id", id);
}
export async function archiveField(supabase: SupabaseClient, id: string) {
  return supabase.from("report_category_fields").update({ status: "archived" }).eq("id", id);
}
