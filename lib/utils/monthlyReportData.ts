import { createClient } from "@/lib/supabase/client";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchMonthlyReportData,type MonthlyReportData } from "./dailyReportExcel";
import { logoRef,resolveSiteLogo,type LogoRef } from "./logos";
import { prepareLogoSet,resolveCoverLogo,type LogoSet } from "./reportLogos";
import { generateCode } from "./generateCode";
import { resolveReportScope,type ReportScope } from "./reportScope";
import { paginateBlocks,contentColWidth } from "./slideFit";

export const GROUPS = [
  { key: "tasks", title: "مهام خدمات الأمن والحراسة" },
  { key: "manpower", title: "توزيع القوة العددية والمعدات اللاسلكية" },
  { key: "problems", title: "المشاكل والتحديات والتوصيات الأمنية" },
  { key: "field_training", title: "التدريب الميداني لعناصر الأمن" },
  { key: "hse_training", title: "تدريب الأمن والسلامة" },
  { key: "achievements", title: "الإنجازات الأمنية البارزة لعناصر الأمن" },
] as const;

export type GroupKey = string;
export type SiteGroup = { key: string; title: string; displayOrder: number };

export type ReportLayout = {
  slideHidden: Record<string, boolean>;
  groupHidden: Record<string, boolean>;
  slideTitles: Record<string, string | null>;
  slideOrder: Record<string, number>;
  groupOrder: string[] | null;
  photos: { cover?: string | null; closing?: string | null };
};
export const EMPTY_LAYOUT: ReportLayout = { slideHidden: {}, groupHidden: {}, slideTitles: {}, slideOrder: {}, groupOrder: null, photos: {} };

type LayoutRow = { slide_hidden: Record<string, boolean>; group_hidden: Record<string, boolean>; slide_titles: Record<string, string | null>; slide_order: Record<string, number>; group_order: string[] | null; photos: ReportLayout["photos"] };
const fromRow = (r: LayoutRow | null): ReportLayout => r ? {
  slideHidden: r.slide_hidden ?? {}, groupHidden: r.group_hidden ?? {}, slideTitles: r.slide_titles ?? {},
  slideOrder: r.slide_order ?? {}, groupOrder: r.group_order ?? null, photos: r.photos ?? {},
} : { ...EMPTY_LAYOUT, slideHidden: {}, groupHidden: {}, slideTitles: {}, slideOrder: {}, photos: {} };

export async function fetchReportLayout(supabase: SupabaseClient, reportId: string | null): Promise<ReportLayout> {
  if (!reportId) return fromRow(null);
  const { data } = await supabase.from("monthly_report_layout").select("slide_hidden, group_hidden, slide_titles, slide_order, group_order, photos").eq("monthly_report_id", reportId).maybeSingle();
  return fromRow(data as LayoutRow | null);
}

export async function updateReportLayout(supabase: SupabaseClient, reportId: string, mut: (l: ReportLayout) => ReportLayout): Promise<ReportLayout | null> {
  const next = mut(await fetchReportLayout(supabase, reportId));
  const { error } = await supabase.from("monthly_report_layout").upsert({
    monthly_report_id: reportId, slide_hidden: next.slideHidden, group_hidden: next.groupHidden, slide_titles: next.slideTitles,
    slide_order: next.slideOrder, group_order: next.groupOrder, photos: next.photos, updated_at: new Date().toISOString(),
  }, { onConflict: "monthly_report_id" });
  return error ? null : next;
}

const periodOf = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;
const visibleIn = (from: string | null | undefined, period?: string) => !from || !period || from <= period;

export async function fetchSiteGroups(supabase: SupabaseClient, siteId: string, period?: string, layout?: ReportLayout | null): Promise<SiteGroup[]> {
  const { data } = await supabase.from("site_report_groups").select("group_key, title_ar, display_order, from_period").eq("site_id", siteId).order("display_order");
  return ((data ?? []) as { group_key: string; title_ar: string; display_order: number; from_period: string | null }[])
    .filter((r) => visibleIn(r.from_period, period) && !layout?.groupHidden[r.group_key])
    .map((r) => ({ key: r.group_key, title: r.title_ar, displayOrder: r.display_order }));
}

export async function addSiteGroup(supabase: SupabaseClient, siteId: string, period: string, title: string, displayOrder: number): Promise<string | null> {
  const groupKey = `custom_${Date.now().toString(36)}`;
  const { error } = await supabase.from("site_report_groups").insert({ site_id: siteId, group_key: groupKey, title_ar: title.trim(), display_order: displayOrder, from_period: period });
  if (error) return null;
  await addSlide(supabase, { siteId, period, groupKey, titleAr: title.trim(), displayOrder: 1000 });
  return groupKey;
}

export const setGroupHidden = (supabase: SupabaseClient, reportId: string, groupKey: string, hidden: boolean) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, groupHidden: { ...l.groupHidden, [groupKey]: hidden } }));

export async function fetchGroupSequence(supabase: SupabaseClient, siteId?: string, layout?: ReportLayout | null, period?: string): Promise<string[]> {
  const [{ data: g }, { data: own }, custom] = await Promise.all([
    supabase.from("report_group_order").select("group_key, display_order"),
    siteId ? supabase.from("site_group_order").select("group_key, display_order").eq("site_id", siteId) : Promise.resolve({ data: [] as { group_key: string; display_order: number }[] }),
    siteId ? fetchSiteGroups(supabase, siteId, period, layout) : Promise.resolve([] as SiteGroup[]),
  ]);
  const rank: Record<string, number> = Object.fromEntries(((g ?? []) as { group_key: string; display_order: number }[]).map((r) => [r.group_key, r.display_order]));
  for (const c of custom) rank[c.key] = 100 + c.displayOrder;
  for (const r of (own ?? []) as { group_key: string; display_order: number }[]) rank[r.group_key] = r.display_order;
  if (layout?.groupOrder) layout.groupOrder.forEach((k, i) => { rank[k] = -1000 + i; });
  const keys = [...GROUPS.map((x) => x.key as string), ...custom.map((c) => c.key)].filter((k) => !layout?.groupHidden[k]);
  return keys.sort((a, b) => (rank[a] ?? 99) - (rank[b] ?? 99));
}

export const saveGroupSequence = (supabase: SupabaseClient, reportId: string, orderedKeys: string[]) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, groupOrder: orderedKeys }));

export type CatalogSection = {
  sectionKey: string;
  titleAr: string;
  groupKey: GroupKey;
  displayOrder: number;
};

export async function fetchSectionCatalog(supabase: SupabaseClient, siteId?: string, layout?: ReportLayout | null, period?: string): Promise<CatalogSection[]> {
  let q = supabase.from("report_section_catalog").select("section_key, title_ar, group_key, display_order, from_period").eq("status", "active").order("display_order");
  q = siteId ? q.or(`site_id.is.null,site_id.eq.${siteId}`) : q.is("site_id", null);
  const [{ data }, sequence, { data: siteOrder }] = await Promise.all([
    q,
    fetchGroupSequence(supabase, siteId, layout, period),
    siteId ? supabase.from("site_slide_order").select("section_key, display_order").eq("site_id", siteId) : Promise.resolve({ data: [] as { section_key: string; display_order: number }[] }),
  ]);
  const ownOrder = new Map(((siteOrder ?? []) as { section_key: string; display_order: number }[]).map((r) => [r.section_key, r.display_order]));
  for (const [k, v] of Object.entries(layout?.slideOrder ?? {})) ownOrder.set(k, v);

  type Row = { section_key: string; title_ar: string; group_key: GroupKey; display_order: number; from_period: string | null };
  const groupOrder: Record<string, number> = Object.fromEntries(sequence.map((k, i) => [k, i]));

  return ((data ?? []) as Row[])
    .filter((r) => visibleIn(r.from_period, period) && groupOrder[r.group_key] !== undefined)
    .map((r) => ({ sectionKey: r.section_key, titleAr: r.title_ar, groupKey: r.group_key, displayOrder: ownOrder.get(r.section_key) ?? r.display_order }))
    .sort((a, b) => (groupOrder[a.groupKey] ?? 99) - (groupOrder[b.groupKey] ?? 99) || a.displayOrder - b.displayOrder);
}

export const reorderSlides = (supabase: SupabaseClient, reportId: string, orderedSectionKeys: string[]) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, slideOrder: { ...l.slideOrder, ...Object.fromEntries(orderedSectionKeys.map((k, i) => [k, i + 1])) } }));

export async function addSlide(
  supabase: SupabaseClient,
  input: { siteId: string; period: string; groupKey: GroupKey; titleAr: string; displayOrder: number }
): Promise<string | null> {
  const sectionKey = `${input.titleAr.trim().toLowerCase().replace(/[^ء-ي٠-٩a-z0-9]+/g, "_").replace(/^_+|_+$/g, "")}_${Date.now().toString(36)}`;
  const { error } = await supabase.from("report_section_catalog").insert({
    section_key: sectionKey,
    title_ar: input.titleAr,
    group_key: input.groupKey,
    is_system: false,
    display_order: input.displayOrder,
    site_id: input.siteId,
    from_period: input.period,
  });
  return error ? null : sectionKey;
}

export const setSlideHidden = (supabase: SupabaseClient, reportId: string, sectionKey: string, hidden: boolean) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, slideHidden: { ...l.slideHidden, [sectionKey]: hidden } }));

export const setSlideTitleForMonth = (supabase: SupabaseClient, reportId: string, key: string, title: string | null) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, slideTitles: { ...l.slideTitles, [key]: title?.trim() ? title.trim() : null } }));

export const setReportPhoto = (supabase: SupabaseClient, reportId: string, which: "cover" | "closing", url: string | null) =>
  updateReportLayout(supabase, reportId, (l) => ({ ...l, photos: { ...l.photos, [which]: url } }));

export async function copyGroupToSite(supabase: SupabaseClient, targetSiteId: string, period: string, title: string, slideTitles: string[]): Promise<boolean> {
  const key = await addSiteGroup(supabase, targetSiteId, period, title, 1);
  if (!key) return false;
  const extra = slideTitles.filter((t) => t.trim() && t.trim() !== title.trim());
  for (let i = 0; i < extra.length; i++) await addSlide(supabase, { siteId: targetSiteId, period, groupKey: key, titleAr: extra[i], displayOrder: 1001 + i });
  return true;
}

export async function findPreviousReport(supabase: SupabaseClient, siteId: string, period: string): Promise<{ id: string; period: string } | null> {
  const { data } = await supabase.from("monthly_reports").select("id, period_month").eq("site_id", siteId).lt("period_month", period).order("period_month", { ascending: false }).limit(1);
  const r = (data ?? [])[0] as { id: string; period_month: string } | undefined;
  return r ? { id: r.id, period: r.period_month } : null;
}

export async function copyFromPreviousMonth(supabase: SupabaseClient, siteId: string, reportId: string, period: string, overwrite = false): Promise<{ ok: boolean; from: string | null; copied: number }> {
  const prev = await findPreviousReport(supabase, siteId, period);
  if (!prev) return { ok: true, from: null, copied: 0 };

  const { data: blocks } = await supabase.from("report_slide_blocks").select("id").eq("is_monthly", false).or(`site_id.is.null,site_id.eq.${siteId}`);
  const ids = ((blocks ?? []) as { id: string }[]).map((b) => b.id);
  const chunk = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

  if (overwrite) {
    for (const part of chunk(ids, 150)) {
      const { error } = await supabase.from("monthly_report_block_values").delete().eq("monthly_report_id", reportId).in("block_id", part);
      if (error) return { ok: false, from: prev.period, copied: 0 };
    }
  }
  const rows: { monthly_report_id: string; block_id: string; content: unknown }[] = [];
  for (const part of chunk(ids, 150)) {
    const { data, error } = await supabase.from("monthly_report_block_values").select("block_id, content").eq("monthly_report_id", prev.id).in("block_id", part);
    if (error) return { ok: false, from: prev.period, copied: 0 };
    for (const v of (data ?? []) as { block_id: string; content: unknown }[]) rows.push({ monthly_report_id: reportId, block_id: v.block_id, content: v.content });
  }
  for (const part of chunk(rows, 100)) {
    const { error } = await supabase.from("monthly_report_block_values").upsert(part, { onConflict: "monthly_report_id,block_id" });
    if (error) return { ok: false, from: prev.period, copied: 0 };
  }
  const lay = await fetchReportLayout(supabase, prev.id);
  const saved = await updateReportLayout(supabase, reportId, () => lay);
  return { ok: !!saved, from: prev.period, copied: rows.length };
}

const DEFAULT_PHOTO_POS = { x: 50, y: 35 };

export function parsePhotoUrl(raw: string): { url: string; x: number; y: number } {
  const idx = raw.indexOf("#pos=");
  if (idx === -1) return { url: raw, ...DEFAULT_PHOTO_POS };
  const url = raw.slice(0, idx);
  const [xs, ys] = raw.slice(idx + 5).split(",");
  const x = Number(xs);
  const y = Number(ys);
  return { url, x: Number.isFinite(x) ? x : DEFAULT_PHOTO_POS.x, y: Number.isFinite(y) ? y : DEFAULT_PHOTO_POS.y };
}

export function withPhotoPosition(raw: string, x: number, y: number): string {
  const { url } = parsePhotoUrl(raw);
  return `${url}#pos=${Math.round(x)},${Math.round(y)}`;
}

export function stripPhotoPosition(raw: string): string {
  return parsePhotoUrl(raw).url;
}

export type BlockType = "title" | "text" | "bullets" | "table" | "photos" | "auto_category" | "manpower";

export type BlockValue =
  | { kind: "title"; text: string }
  | { kind: "text"; text: string; photos: string[] }
  | { kind: "bullets"; items: string[]; photos: string[] }
  | { kind: "table"; headers: string[]; rows: (string | number)[][]; photos: string[]; isCounter?: boolean; rowPhotos?: (string | null)[]; cellPhotos?: (string | null)[]; rowIds?: string[] }
  | { kind: "photos"; photos: string[] }
  | { kind: "manpower"; lines: ManpowerLine[] }
  | { kind: "topics"; topics: { name: string; lessonTitle: string | null; points: string[]; sessions: number }[]; photos: string[] };

export type ResolvedBlock = {
  id: string;
  siteId: string | null;
  blockType: BlockType;
  isMonthly: boolean;
  categoryCode: string | null;
  displayOrder: number;
  value: BlockValue;
};

type RawBlockRow = {
  id: string;
  section_key: string;
  site_id: string | null;
  block_type: BlockType;
  is_monthly: boolean;
  category_code: string | null;
  display_order: number;
  content: Record<string, unknown>;
};

function resolveAutoCategory(display: string, categoryCode: string, dailyData: MonthlyReportData): BlockValue {
  const entries = (dailyData.byCategory[categoryCode] ?? []).filter((e) => e.includeInMonthlyReport);
  const isLost = categoryCode === "lost_found";
  const photoColumn = isLost || categoryCode === "notable_achievements";
  if (display === "table" || isLost) {
    const customCols = (dailyData.logFieldsByCategory[categoryCode] ?? []).map((f) => ({ key: f.field_key, label: f.label_ar }));
    const isAchievements = categoryCode === "notable_achievements";
    const columns = isAchievements
      ? [
          { key: "description", label: "البيان" },
          { key: "location_free", label: "المكان" },
          { key: "entry_time_only", label: "الوقت" },
          { key: "entry_date", label: "التاريخ" },
        ]
      : [
          { key: "description", label: "البيان" },
          { key: "entry_date", label: "التاريخ" },
          ...customCols,
          ...(customCols.length === 0 ? [{ key: "location_free", label: "المكان" }] : []),
        ];
    return {
      kind: "table",
      headers: columns.map((c) => c.label),
      rows: entries.map((e) => columns.map((c) => {
        if (c.key === "description") return e.description ?? "";
        if (c.key === "entry_date") return e.entry_time ? new Date(e.entry_time).toLocaleDateString("ar-EG") : "";
        if (c.key === "entry_time_only") return e.entry_time ? new Date(e.entry_time).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "";
        if (c.key === "location_free") return e.location_free ?? "";
        return String(e.custom_fields?.[c.key] ?? "");
      })),
      photos: photoColumn ? [] : entries.flatMap((e) => e.photos),
      cellPhotos: photoColumn ? entries.map((e) => e.photos[0] ?? null) : undefined,
      rowIds: isAchievements ? entries.map((e) => e.id) : undefined,
      rowPhotos: photoColumn
        ? undefined
        : entries.map((e) => e.photos[0] ?? null),
    };
  }
  if (display === "counter") {
    const byDay = dailyData.counterByCategoryAndDay[categoryCode] ?? [];
    const fieldDefs = dailyData.logFieldsByCategory[categoryCode] ?? [];
    const rows = fieldDefs.map((f) => {
      const val = f.monthly_aggregation === "last"
        ? [...byDay].reverse().find((d) => d?.[f.field_key] !== undefined && d?.[f.field_key] !== null)?.[f.field_key] ?? 0
        : byDay.reduce((s: number, d) => s + (d?.[f.field_key] ?? 0), 0);
      return [f.label_ar, val] as [string, number];
    });
    return { kind: "table", headers: ["البيان", "العدد"], rows, photos: [], isCounter: true };
  }
  return { kind: "bullets", items: entries.map((e) => e.description ?? "").filter(Boolean), photos: entries.flatMap((e) => e.photos) };
}

type TrainingSessionRow = {
  site_id?: string;
  session_date: string;
  shift: "day" | "night";
  trainer_name: string;
  attendee_count: number;
  notes: string | null;
  photos: string[];
  topic: { name_ar: string; lesson_title: string | null; outline_text: string | null } | null;
  custom_topic_text: string | null;
};

function resolveTrainingCategory(sessions: TrainingSessionRow[]): BlockValue {
  const sorted = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  return {
    kind: "table",
    headers: ["التدريب", "الوردية", "عدد الحضور", "التاريخ", "القائم بالتدريب", "ملاحظات"],
    rows: sorted.map((s) => [
      s.topic?.name_ar ?? s.custom_topic_text ?? "—",
      s.shift === "day" ? "الوردية النهارية" : "الوردية الليلية",
      s.attendee_count,
      new Date(s.session_date).toLocaleDateString("ar-EG"),
      s.trainer_name,
      s.notes ?? "",
    ]),
    photos: sorted.flatMap((s) => s.photos),
    rowPhotos: roundRobinPhotos(sorted.map((s) => s.photos), 4),
  };
}

function roundRobinPhotos(lists: string[][], max: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < max && lists.some((l) => i < l.length); i++) {
    for (const l of lists) if (i < l.length && out.length < max) out.push(l[i]);
  }
  return out;
}

function resolveTrainingTopics(sessions: TrainingSessionRow[]): BlockValue {
  const sorted = [...sessions].sort((a, b) => a.session_date.localeCompare(b.session_date));
  const byName = new Map<string, { name: string; lessonTitle: string | null; points: string[]; sessions: number }>();
  for (const s of sorted) {
    const name = s.topic?.name_ar ?? s.custom_topic_text;
    if (!name) continue;
    const cur = byName.get(name);
    if (cur) { cur.sessions++; continue; }
    byName.set(name, {
      name,
      lessonTitle: s.topic?.lesson_title ?? null,
      points: (s.topic?.outline_text ?? "").split("\n").map((l) => l.trim()).filter(Boolean),
      sessions: 1,
    });
  }
  return { kind: "topics", topics: Array.from(byName.values()), photos: sorted.flatMap((s) => s.photos).slice(0, 4) };
}

async function fetchTrainingSessionsForMonth(
  supabase: SupabaseClient,
  siteId: string,
  trainingType: "field" | "hse",
  year: number,
  month: number,
  memberSiteIds?: string[],
  branchNames?: Record<string, string>
): Promise<TrainingSessionRow[]> {
  const monthStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
  const { data } = await supabase
    .from("training_sessions")
    .select("site_id, session_date, shift, trainer_name, attendee_count, notes, photos, custom_topic_text, topic:training_topics_catalog(name_ar, lesson_title, outline_text)")
    .in("site_id", memberSiteIds && memberSiteIds.length ? memberSiteIds : [siteId])
    .eq("training_type", trainingType)
    .gte("session_date", monthStart)
    .lte("session_date", monthEnd);
  const rows = (data ?? []) as unknown as TrainingSessionRow[];
  if (branchNames) {
    return rows.map((r) => {
      const b = r.site_id ? branchNames[r.site_id] : "";
      return b ? { ...r, notes: `الفرع: ${b}${r.notes ? " — " + r.notes : ""}` } : r;
    });
  }
  return rows;
}

export async function fetchAllBlocksResolved(
  supabase: SupabaseClient,
  siteId: string,
  monthlyReportId: string | null,
  dailyData: MonthlyReportData,
  manpowerLines: ManpowerLine[],
  reportYear?: number,
  reportMonth?: number,
  scope?: ReportScope
): Promise<Record<string, ResolvedBlock[]>> {
  const { data: blockRows } = await supabase
    .from("report_slide_blocks")
    .select("id, section_key, site_id, block_type, is_monthly, category_code, display_order, content")
    .or(`site_id.is.null,site_id.eq.${siteId}`)
    .order("display_order");

  const allRows = (blockRows ?? []) as RawBlockRow[];
  const siteAutoKeys = new Set(
    allRows.filter((r) => r.site_id !== null && r.block_type === "auto_category").map((r) => `${r.section_key}|${r.category_code}`)
  );
  const rows = allRows.filter((r) => !(r.site_id === null && r.block_type === "auto_category" && siteAutoKeys.has(`${r.section_key}|${r.category_code}`)));

  const [fieldSessions, hseSessions] = reportYear && reportMonth
    ? await Promise.all([
        fetchTrainingSessionsForMonth(supabase, siteId, "field", reportYear, reportMonth, scope?.unified ? scope.memberSiteIds : undefined, scope?.unified ? scope.siteNames : undefined),
        fetchTrainingSessionsForMonth(supabase, siteId, "hse", reportYear, reportMonth, scope?.unified ? scope.memberSiteIds : undefined, scope?.unified ? scope.siteNames : undefined),
      ])
    : [[], []];

  const valueIds = rows.filter((r) => r.block_type !== "auto_category" && r.block_type !== "manpower").map((r) => r.id);
  let monthlyValues: Record<string, Record<string, unknown>> = {};
  if (monthlyReportId && valueIds.length > 0) {
    for (let i = 0; i < valueIds.length; i += 150) {
      const { data: mv } = await supabase
        .from("monthly_report_block_values")
        .select("block_id, content")
        .eq("monthly_report_id", monthlyReportId)
        .in("block_id", valueIds.slice(i, i + 150));
      for (const r of (mv ?? []) as { block_id: string; content: Record<string, unknown> }[]) monthlyValues[r.block_id] = r.content;
    }
  }

  const bySection: Record<string, ResolvedBlock[]> = {};

  for (const r of rows) {
    if (r.section_key === "hse_topic") continue;
    const src = r.is_monthly ? (monthlyValues[r.id] ?? {}) : (monthlyValues[r.id] ?? r.content);
    let value: BlockValue;

    switch (r.block_type) {
      case "title":
        value = { kind: "title", text: (src.text as string) ?? "" };
        break;
      case "text":
        value = { kind: "text", text: (src.text as string) ?? "", photos: (src.photos as string[]) ?? [] };
        break;
      case "bullets":
        value = { kind: "bullets", items: (src.items as string[]) ?? [], photos: (src.photos as string[]) ?? [] };
        break;
      case "table":
        value = { kind: "table", headers: (src.headers as string[]) ?? [], rows: (src.rows as (string | number)[][]) ?? [], photos: (src.photos as string[]) ?? [] };
        break;
      case "photos":
        value = { kind: "photos", photos: (src.photos as string[]) ?? [] };
        break;
      case "manpower":
        value = { kind: "manpower", lines: manpowerLines };
        break;
      case "auto_category":
        value = r.category_code === "training_sessions"
          ? resolveTrainingCategory(fieldSessions)
          : r.category_code === "hse_training"
          ? resolveTrainingCategory(hseSessions)
          : resolveAutoCategory((r.content.display as string) ?? "list", r.category_code ?? "", dailyData);
        break;
      default:
        continue;
    }

    if (!bySection[r.section_key]) bySection[r.section_key] = [];
    bySection[r.section_key].push({
      id: r.id,
      siteId: r.site_id,
      blockType: r.block_type,
      isMonthly: r.is_monthly,
      categoryCode: r.category_code,
      displayOrder: r.display_order,
      value,
    });
  }

  bySection["hse_topic"] = [{
    id: "auto:hse_topic", siteId: null, blockType: "auto_category", isMonthly: false, categoryCode: "hse_topic", displayOrder: 10,
    value: resolveTrainingTopics(hseSessions),
  }];

  Object.values(bySection).forEach((list) => list.sort((a, b) => a.displayOrder - b.displayOrder));
  return bySection;
}

export async function addBlock(
  supabase: SupabaseClient,
  siteId: string,
  sectionKey: string,
  blockType: Exclude<BlockType, "auto_category" | "manpower">,
  isMonthly: boolean,
  displayOrder: number
): Promise<string | null> {
  const { data, error } = await supabase
    .from("report_slide_blocks")
    .insert({ section_key: sectionKey, site_id: siteId, block_type: blockType, is_monthly: isMonthly, display_order: displayOrder, content: {} })
    .select("id")
    .single();
  return error || !data ? null : data.id;
}

export async function saveBlockValue(
  supabase: SupabaseClient,
  blockId: string,
  isMonthly: boolean,
  monthlyReportId: string | null,
  content: Record<string, unknown>
): Promise<boolean> {
  if (monthlyReportId) {
    const { error } = await supabase
      .from("monthly_report_block_values")
      .upsert({ monthly_report_id: monthlyReportId, block_id: blockId, content }, { onConflict: "monthly_report_id,block_id" });
    return !error;
  }
  if (isMonthly) return false;
  const { error } = await supabase.from("report_slide_blocks").update({ content }).eq("id", blockId);
  return !error;
}

export type ManpowerLine = {
  shiftCode: "SHF-DAY" | "SHF-NIGHT";
  roleName: string;
  roleRank: number;
  requiredCount: number;
  displayOrder: number;
};

export async function fetchManpowerTable(siteId: string, monthEndDate: string, memberSiteIds?: string[]): Promise<ManpowerLine[]> {
  if (!memberSiteIds || memberSiteIds.length <= 1) return fetchManpowerForSite(siteId, monthEndDate);
  const all = (await Promise.all(memberSiteIds.map((id) => fetchManpowerForSite(id, monthEndDate)))).flat();
  const merged = new Map<string, ManpowerLine>();
  for (const l of all) {
    const k = `${l.shiftCode}|${l.roleName}`;
    const cur = merged.get(k);
    if (cur) cur.requiredCount += l.requiredCount;
    else merged.set(k, { ...l });
  }
  return Array.from(merged.values());
}

async function fetchManpowerForSite(siteId: string, monthEndDate: string): Promise<ManpowerLine[]> {
  const supabase = createClient();

  const { data: struct } = await supabase.from("site_structures").select("id").eq("site_id", siteId).eq("status", "active").maybeSingle();
  if (!struct) return [];

  const { data: ver } = await supabase
    .from("site_structure_versions")
    .select("id")
    .eq("site_structure_id", struct.id)
    .lte("effective_date", monthEndDate)
    .order("effective_date", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!ver) return [];

  const { data: lines } = await supabase
    .from("structure_lines")
    .select("required_count, display_order, shifts(code), ref_manpower_roles(name_ar, display_order)")
    .eq("version_id", ver.id)
    .order("display_order");

  type Raw = {
    required_count: number;
    display_order: number;
    shifts: { code: "SHF-DAY" | "SHF-NIGHT" } | null;
    ref_manpower_roles: { name_ar: string; display_order: number } | null;
  };

  return ((lines ?? []) as unknown as Raw[])
    .filter((l) => l.shifts && l.ref_manpower_roles)
    .map((l) => ({
      shiftCode: l.shifts!.code,
      roleName: l.ref_manpower_roles!.name_ar,
      roleRank: l.ref_manpower_roles!.display_order,
      requiredCount: l.required_count,
      displayOrder: l.display_order,
    }));
}

const SITE_SPECIFIC_SECTIONS = new Set(["car_counter"]);

export type ReportLogos = {
  cover: LogoSet | null;
  slide: LogoSet | null;
  coverFromClient: boolean;
  slideFromClient: boolean;
  coverOwn: LogoRef | null;
  slideOwn: LogoRef | null;
  clientRef: LogoRef | null;
  clientName: string | null;
  coverScale: number;
};

export async function resolveReportLogos(
  site: { logo_url: string | null; logo_dark_bg: boolean | null; logo_from_client: boolean | null; cover_logo_url: string | null; cover_logo_dark_bg: boolean | null; cover_logo_from_client: boolean | null; cover_logo_scale?: number | null } | null,
  client: { name: string | null; logo_url: string | null; logo_dark_bg: boolean | null } | null,
): Promise<ReportLogos> {
  const clientRef = logoRef(client);
  const [cover, slide] = await Promise.all([
    prepareLogoSet(resolveCoverLogo(site, client)),
    prepareLogoSet(resolveSiteLogo(site, client)),
  ]);
  return {
    cover, slide,
    coverFromClient: !!site?.cover_logo_from_client,
    slideFromClient: !!site?.logo_from_client,
    coverOwn: site?.cover_logo_url ? { url: site.cover_logo_url, white: !!site.cover_logo_dark_bg } : null,
    slideOwn: site?.logo_url ? { url: site.logo_url, white: !!site.logo_dark_bg } : null,
    clientRef,
    clientName: client?.name ?? null,
    coverScale: Number(site?.cover_logo_scale ?? 1) || 1,
  };
}

export async function fetchReportLogos(supabase: SupabaseClient, siteId: string): Promise<ReportLogos> {
  const { data } = await supabase.from("sites")
    .select("logo_url, logo_dark_bg, logo_from_client, cover_logo_url, cover_logo_dark_bg, cover_logo_from_client, cover_logo_scale, clients(name, logo_url, logo_dark_bg)")
    .eq("id", siteId).maybeSingle();
  type Row = Parameters<typeof resolveReportLogos>[0] & { clients: Parameters<typeof resolveReportLogos>[1] | Parameters<typeof resolveReportLogos>[1][] };
  const row = data as unknown as Row | null;
  const client = Array.isArray(row?.clients) ? row?.clients[0] ?? null : row?.clients ?? null;
  return resolveReportLogos(row, client);
}

export type MonthlyReportSourceData = {
  siteId: string;
  siteName: string;
  siteLogoUrl: string | null;
  logos: ReportLogos;
  siteCoverPhotoUrl: string | null;
  siteClosingPhotoUrl: string | null;
  approval: { byName: string; at: string } | null;
  year: number;
  month: number;
  catalog: CatalogSection[];
  blocksBySection: Record<string, ResolvedBlock[]>;
  siteGroups?: SiteGroup[];
  groupSequence?: string[];
  layout?: ReportLayout;
  reportId?: string | null;
  period?: string;
  hiddenSlides?: CatalogSection[];
  hiddenGroups?: { key: string; title: string }[];
  titleOverrides?: Record<string, string>;
};

export async function fetchMonthlyReportSourceData(
  siteId: string,
  siteName: string,
  year: number,
  month: number,
  monthlyReportId: string | null
): Promise<MonthlyReportSourceData> {
  const supabase = createClient();
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const scope = await resolveReportScope(supabase, siteId);
  const period = periodOf(year, month);
  const layout = await fetchReportLayout(supabase, monthlyReportId);
  const [dailyData, catalog, manpowerLines, siteRow] = await Promise.all([
    fetchMonthlyReportData(supabase, siteId, siteName, year, month, scope),
    fetchSectionCatalog(supabase, siteId, layout, period),
    fetchManpowerTable(siteId, monthEnd, scope.unified ? scope.memberSiteIds : undefined),
    supabase.from("sites").select("cover_photo_url, closing_photo_url, logo_url, logo_dark_bg, logo_from_client, cover_logo_url, cover_logo_dark_bg, cover_logo_from_client, cover_logo_scale, clients(name, logo_url, logo_dark_bg)").eq("id", siteId).maybeSingle(),
  ]);
  type SiteLogoRow = Parameters<typeof resolveReportLogos>[0] & { cover_photo_url: string | null; closing_photo_url: string | null; clients: Parameters<typeof resolveReportLogos>[1] | Parameters<typeof resolveReportLogos>[1][] };
  const siteData = siteRow.data as unknown as SiteLogoRow | null;
  const siteClient = Array.isArray(siteData?.clients) ? siteData?.clients[0] ?? null : siteData?.clients ?? null;
  const logos = await resolveReportLogos(
    scope.unified && siteData ? { ...siteData, logo_from_client: true, cover_logo_from_client: true } : siteData,
    siteClient,
  );

  const blocksBySection = await fetchAllBlocksResolved(supabase, siteId, monthlyReportId, dailyData, manpowerLines, year, month, scope);

  const siteCategoryCodes = new Set(dailyData.sheetsForExport.map((s) => s.code));
  const { data: ovRows } = await supabase.from("site_slide_titles").select("section_key, title_ar").eq("site_id", siteId);
  const titleOverrides: Record<string, string> = Object.fromEntries(((ovRows ?? []) as { section_key: string; title_ar: string }[]).map((r) => [r.section_key, r.title_ar]));
  for (const [k, v] of Object.entries(layout.slideTitles)) { if (v) titleOverrides[k] = v; else delete titleOverrides[k]; }
  const allSiteGroups = await fetchSiteGroups(supabase, siteId, period, null);
  const siteGroups = allSiteGroups.filter((g) => !layout.groupHidden[g.key]);
  const groupSequence = await fetchGroupSequence(supabase, siteId, layout, period);
  const { data: hiddenRows } = await supabase.from("site_hidden_slides").select("section_key").eq("site_id", siteId);
  const hiddenKeys = new Set(((hiddenRows ?? []) as { section_key: string }[]).map((r) => r.section_key));
  const isHidden = (k: string) => (k in layout.slideHidden ? layout.slideHidden[k] : hiddenKeys.has(k));
  const hiddenSlides = catalog.filter((c) => isHidden(c.sectionKey)).map((c) => (titleOverrides[c.sectionKey] ? { ...c, titleAr: titleOverrides[c.sectionKey] } : c));
  const visibleCatalog = catalog
    .filter((c) => !isHidden(c.sectionKey))
    .filter((c) => !SITE_SPECIFIC_SECTIONS.has(c.sectionKey) || siteCategoryCodes.has(c.sectionKey))
    .map((c) => (titleOverrides[c.sectionKey] ? { ...c, titleAr: titleOverrides[c.sectionKey] } : c));

  let approval: MonthlyReportSourceData["approval"] = null;
  if (monthlyReportId) {
    const { data: rep } = await supabase
      .from("monthly_reports")
      .select("status, reviewed_at, reviewer:reviewed_by(full_name_ar)")
      .eq("id", monthlyReportId)
      .maybeSingle();
    const r = rep as unknown as { status: string; reviewed_at: string | null; reviewer: { full_name_ar: string | null } | null } | null;
    if (r && (r.status === "approved" || r.status === "sent") && r.reviewed_at) {
      approval = { byName: r.reviewer?.full_name_ar ?? "الإدارة العليا", at: r.reviewed_at };
    }
  }

  return {
    approval,
    siteId,
    siteName: scope.unified && scope.displayName ? scope.displayName : siteName,
    siteLogoUrl: dailyData.siteLogoUrl,
    logos,
    siteCoverPhotoUrl: layout.photos.cover !== undefined ? layout.photos.cover : siteData?.cover_photo_url ?? null,
    siteClosingPhotoUrl: layout.photos.closing !== undefined ? layout.photos.closing : siteData?.closing_photo_url ?? null,
    year,
    month,
    catalog: visibleCatalog,
    siteGroups,
    groupSequence,
    layout,
    reportId: monthlyReportId,
    period,
    hiddenSlides,
    hiddenGroups: [...GROUPS.map((g) => ({ key: g.key as string, title: g.title as string })), ...allSiteGroups.map((g) => ({ key: g.key, title: g.title }))].filter((g) => layout.groupHidden[g.key]),
    blocksBySection,
    titleOverrides,
  };
}

export type MonthlyReportStatus = "draft" | "review" | "returned" | "approved" | "sent" | "archived";
export type MonthlyReportRecord = { id: string; status: MonthlyReportStatus };

export const isReportEditable = (status: MonthlyReportStatus | undefined | null) => !status || status === "draft" || status === "returned";

function periodKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export async function findOrCreateMonthlyReport(
  supabase: SupabaseClient,
  siteId: string,
  year: number,
  month: number
): Promise<MonthlyReportRecord | null> {
  const period = periodKey(year, month);
  const { data: existing } = await supabase.from("monthly_reports").select("id, status").eq("site_id", siteId).eq("period_month", period).maybeSingle();
  if (existing) return existing as MonthlyReportRecord;

  const code = await generateCode(supabase, "monthly_reports", "MR");
  const { data: created, error } = await supabase
    .from("monthly_reports")
    .insert({ code, site_id: siteId, period_month: period, status: "draft" })
    .select("id, status")
    .single();
  if (error || !created) return null;
  try { await copyFromPreviousMonth(supabase, siteId, (created as MonthlyReportRecord).id, period); } catch {  }
  return created as MonthlyReportRecord;
}

export type EventPhoto = { url: string; date: string; text: string; category: string };

export async function fetchMonthEventPhotos(supabase: SupabaseClient, siteId: string, year: number, month: number): Promise<EventPhoto[]> {
  const mm = String(month).padStart(2, "0");
  const from = `${year}-${mm}-01`;
  const to = `${year}-${mm}-${String(new Date(year, month, 0).getDate()).padStart(2, "0")}`;

  const scope = await resolveReportScope(supabase, siteId);
  const { data: reports } = await supabase.from("daily_reports").select("id, operational_date").in("site_id", scope.memberSiteIds).gte("operational_date", from).lte("operational_date", to);
  const dateByReport = new Map<string, string>(((reports ?? []) as { id: string; operational_date: string }[]).map((r) => [r.id, r.operational_date]));
  if (dateByReport.size === 0) return [];

  const chunk = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

  type EntryRow = { id: string; daily_report_id: string; description: string | null; ref_report_categories: { name_ar: string | null } | null };
  const entries: EntryRow[] = [];
  for (const ids of chunk(Array.from(dateByReport.keys()), 60)) {
    const { data } = await supabase
      .from("daily_report_entries")
      .select("id, daily_report_id, description, ref_report_categories(name_ar)")
      .in("daily_report_id", ids);
    entries.push(...((data ?? []) as unknown as EntryRow[]));
  }
  const entryById = new Map(entries.map((e) => [e.id, e]));

  const out: EventPhoto[] = [];
  for (const ids of chunk(entries.map((e) => e.id), 60)) {
    const { data } = await supabase
      .from("attachments")
      .select("entity_id, file_url, created_at")
      .eq("entity_type", "daily_report_entry")
      .in("entity_id", ids)
      .order("created_at", { ascending: false });
    for (const a of (data ?? []) as { entity_id: string; file_url: string }[]) {
      const e = entryById.get(a.entity_id);
      if (!e || !a.file_url) continue;
      out.push({
        url: a.file_url,
        date: dateByReport.get(e.daily_report_id) ?? "",
        text: (e.description ?? "").trim(),
        category: e.ref_report_categories?.name_ar ?? "",
      });
    }
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}

export async function saveSiteLogo(supabase: SupabaseClient, siteId: string, url: string, white = false): Promise<boolean> {
  const { data, error } = await supabase.rpc("set_site_logo", { p_site_id: siteId, p_url: url, p_white: white });
  return !error && data === true;
}

export async function saveSiteCoverLogo(
  supabase: SupabaseClient,
  siteId: string,
  input: { fromClient: boolean } | { url: string; white: boolean }
): Promise<boolean> {
  const args = "fromClient" in input
    ? { p_site_id: siteId, p_from_client: input.fromClient }
    : { p_site_id: siteId, p_from_client: false, p_url: input.url, p_white: input.white };
  const { data, error } = await supabase.rpc("set_site_cover_logo", args);
  return !error && data === true;
}

export async function saveSiteCoverLogoScale(supabase: SupabaseClient, siteId: string, scale: number): Promise<boolean> {
  const { data, error } = await supabase.rpc("set_site_cover_logo_scale", { p_site_id: siteId, p_scale: scale });
  return !error && data === true;
}

export async function saveSiteLogoSource(supabase: SupabaseClient, siteId: string, fromClient: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc("set_site_logo_source", { p_site_id: siteId, p_from_client: fromClient });
  return !error && data === true;
}

export async function saveSiteClosingPhoto(supabase: SupabaseClient, siteId: string, url: string | null): Promise<boolean> {
  const { data, error } = await supabase.rpc("set_site_closing_photo", { p_site_id: siteId, p_url: url });
  return !error && data === true;
}

export async function saveSiteCoverPhoto(supabase: SupabaseClient, siteId: string, url: string | null): Promise<boolean> {
  const { data, error } = await supabase.rpc("set_site_cover_photo", { p_site_id: siteId, p_url: url });
  return !error && data === true;
}

export type ReportBodyBlock =
  | { kind: "title"; text: string }
  | { kind: "text"; text: string }
  | { kind: "bullets"; items: string[]; start?: number }
  | { kind: "table"; headers: string[]; rows: (string | number)[][]; highlightRows?: number[]; style?: "stats"; rowPhotos?: (string | null)[]; cellPhotos?: (string | null)[]; start?: number }
  | { kind: "manpower"; shifts: { code: "SHF-DAY" | "SHF-NIGHT"; label: string; total: number; lines: { role: string; count: number }[] }[]; grandTotal: number };

export type ReportSlide = {
  kind: "cover" | "divider" | "thankyou" | "content";
  title: string;
  sectionKey?: string;
  blocks: ReportBodyBlock[];
  photos: string[];
  pageNo?: string;
};

export const MERGED_SLIDES: { keys: string[]; title: string }[] = [
  { keys: ["site_problems", "security_threats", "recommendations"], title: "المشاكل والتحديات والتوصيات الأمنية" },
];

export function getMergeDef(sectionKey: string): { keys: string[]; title: string } | undefined {
  return MERGED_SLIDES.find((m) => m.keys.includes(sectionKey));
}

export function buildReportSlides(source: MonthlyReportSourceData): ReportSlide[] {
  const monthLabelEn = new Date(source.year, source.month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const slides: ReportSlide[] = [{ kind: "cover", title: source.siteName, blocks: [{ kind: "text", text: monthLabelEn }], photos: [] }];

  const mergedMemberKeys = new Set(MERGED_SLIDES.flatMap((m) => m.keys));

  function sectionToBlocks(sectionKey: string): { blocks: ReportBodyBlock[]; photos: string[] } {
    const resolved = source.blocksBySection[sectionKey] ?? [];
    const blocks: ReportBodyBlock[] = [];
    const photos: string[] = [];

    for (const b of resolved) {
      if (b.value.kind === "title") blocks.push({ kind: "title", text: b.value.text });
      else if (b.value.kind === "text") { blocks.push({ kind: "text", text: b.value.text }); photos.push(...b.value.photos); }
      else if (b.value.kind === "bullets") { blocks.push({ kind: "bullets", items: b.value.items }); photos.push(...b.value.photos); }
      else if (b.value.kind === "table") {
        blocks.push({ kind: "table", headers: b.value.headers, rows: b.value.rows, style: b.value.isCounter ? "stats" : undefined, rowPhotos: b.value.rowPhotos, cellPhotos: b.value.cellPhotos });
        if (!b.value.rowPhotos) photos.push(...b.value.photos);
      }
      else if (b.value.kind === "photos") photos.push(...b.value.photos);
      else if (b.value.kind === "topics") {
        if (b.value.topics.length === 0) blocks.push({ kind: "bullets", items: [] });
        for (const t of b.value.topics) {
          blocks.push({ kind: "title", text: t.name });
          if (t.lessonTitle) blocks.push({ kind: "text", text: t.lessonTitle });
          if (t.points.length > 0) blocks.push({ kind: "bullets", items: t.points });
        }
        photos.push(...b.value.photos);
      }
      else if (b.value.kind === "manpower") {
        const mp = b.value;
        const shifts: Extract<ReportBodyBlock, { kind: "manpower" }>["shifts"] = [];
        (["SHF-DAY", "SHF-NIGHT"] as const).forEach((code) => {
          const lines = mp.lines.filter((l) => l.shiftCode === code).sort((x, y) => x.roleRank - y.roleRank);
          if (lines.length === 0) return;
          shifts.push({
            code,
            label: code === "SHF-DAY" ? "الوردية النهارية" : "الوردية الليلية",
            total: lines.reduce((n, l) => n + l.requiredCount, 0),
            lines: lines.map((l) => ({ role: l.roleName, count: l.requiredCount })),
          });
        });
        blocks.push({ kind: "manpower", shifts, grandTotal: shifts.reduce((n, sh) => n + sh.total, 0) });
      }
    }

    return { blocks, photos };
  }

  let n = 2;
  let lastGroup: GroupKey | null = null;
  const consumedKeys = new Set<string>();

  for (const section of source.catalog) {
    if (consumedKeys.has(section.sectionKey)) continue;

    if (section.groupKey !== lastGroup) {
      lastGroup = section.groupKey;
      const groupTitle = GROUPS.find((g) => g.key === section.groupKey)?.title ?? source.siteGroups?.find((g) => g.key === section.groupKey)?.title ?? "";
      slides.push({ kind: "divider", title: groupTitle, blocks: [], photos: [], pageNo: String(n++).padStart(2, "0") });
    }

    const mergeDef = mergedMemberKeys.has(section.sectionKey)
      ? MERGED_SLIDES.find((m) => m.keys.includes(section.sectionKey))
      : undefined;

    if (mergeDef) {
      const members = source.catalog.filter((s) => mergeDef.keys.includes(s.sectionKey));
      const blocks: ReportBodyBlock[] = [];
      const photos: string[] = [];
      for (const member of members) {
        consumedKeys.add(member.sectionKey);
        const conv = sectionToBlocks(member.sectionKey);
        if (conv.blocks.length === 0 && conv.photos.length === 0) continue;
        blocks.push({ kind: "title", text: member.titleAr });
        blocks.push(...conv.blocks);
        photos.push(...conv.photos);
      }
      const mergeTitle = source.titleOverrides?.[`merge:${mergeDef.keys[0]}`] ?? mergeDef.title;
      const partsList = paginateBlocks(blocks, contentColWidth(photos.length > 0));
      partsList.forEach((partBlocks, pi) => {
        slides.push({
          kind: "content",
          title: pi === 0 ? mergeTitle : `${mergeTitle} (تابع)`,
          sectionKey: mergeDef.keys[0],
          blocks: partBlocks,
          photos: pi === 0 ? photos : [],
          pageNo: String(n++).padStart(2, "0"),
        });
      });
      continue;
    }

    const conv = sectionToBlocks(section.sectionKey);
    const skipSplit = section.sectionKey === "manager_duties" && conv.photos.length === 0;
    const parts = skipSplit ? [conv.blocks] : paginateBlocks(conv.blocks, contentColWidth(conv.photos.length > 0));
    parts.forEach((partBlocks, pi) => {
      slides.push({
        kind: "content",
        title: pi === 0 ? section.titleAr : `${section.titleAr} (تابع)`,
        sectionKey: section.sectionKey,
        blocks: partBlocks,
        photos: pi === 0 ? conv.photos : [],
        pageNo: String(n++).padStart(2, "0"),
      });
    });
  }

  slides.push({ kind: "thankyou", title: "Thank You", blocks: [], photos: [] });
  return slides;
}
