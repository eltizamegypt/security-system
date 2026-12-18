"use client";

import { useState,useEffect,useCallback,useRef,useMemo } from "react";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import dynamic from "next/dynamic";
import { useRouter,useSearchParams } from "next/navigation";
import { Plus,X,ChevronLeft,ChevronRight,FileSpreadsheet,AlertTriangle,CalendarRange } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { operationalToday } from "@/lib/utils/operationalDay";
import { useHeaderHeight } from "@/lib/utils/useHeaderHeight";
import {
fetchReportCategories,
ReportCategory,
counterFieldsFor,
DailyReportEntry,
EntryStatus,
categoryIconFor,
getCurrentAppUserId,
fetchAttachmentsForEntries,
EventPhoto,
type NewEntryRow,
getLastSeenAt,
markSeenNow,
fetchAllCategoryFields,
CategoryField,
} from "@/lib/utils/dailyEvents";
import EventForm from "@/components/daily-events/EventForm";
import EntryDetailsForm from "@/components/daily-events/EntryDetailsForm";
import QuickEventForm from "@/components/daily-events/QuickEventForm";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import EventHistoryCard,{ ReclassifyOption,PlaceOption } from "@/components/daily-events/EventHistoryCard";
import PeriodPickerSheet,{ periodScopeLabel,type PeriodScope } from "@/components/daily-events/PeriodPickerSheet";
import { fetchDeploymentPointsForSite,fetchPhotosForIncidents,incidentStatusBadge,severityBadge,type Incident } from "@/lib/utils/incidents";
import { openNativePicker } from "@/lib/utils/nativePicker";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
const DailyReportReviewContent = dynamic(() => import("@/components/daily-events/DailyReportReviewContent"), { ssr: false });

type Site = { id: string; name: string };
type Row = NewEntryRow;

type IncidentRow = Incident & {
  categoryName: string | null;
  severityName: string | null;
  severityCode: string | null;
  reporterDisplay: string;
  photos: string[];
};

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "الآن";
  if (mins < 60) return `من ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `من ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days === 1) return "أمس";
  return `من ${days} يوم`;
}

function dateGroupLabel(dateStr: string): string {
  const today = todayStr();
  const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  if (dateStr === today) return "اليوم";
  if (dateStr === yest) return "أمس";
  const d = new Date(dateStr);
  const opts: Intl.DateTimeFormatOptions =
    d.getFullYear() === new Date().getFullYear() ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" };
  return d.toLocaleDateString("ar-EG", opts);
}

function monthBounds(year: number, month: number): { start: string; end: string } {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(year, month, 0).getDate();
  return { start: `${year}-${mm}-01`, end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}` };
}

const FEED_DAYS = 14;

export default function SiteManagerDailyEventsPage() {
  const { can } = useScreenAccess();
  const supabase = createClient();
  const router = useRouter();
  const { headerH } = useHeaderHeight();

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);
  const [showReport, setShowReport] = useState(false);
  const searchParams = useSearchParams();
  useEffect(() => {
    if (searchParams.get("openReport") === "1") setShowReport(true);
  }, [searchParams]);
  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [deploymentPoints, setDeploymentPoints] = useState<PlaceOption[]>([]);

  const [rows, setRows] = useState<Row[]>([]);
  const rowsRef = useRef<Row[]>([]);
  useEffect(() => { rowsRef.current = rows; }, [rows]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [feedLimit, setFeedLimit] = useState(12);
  const [unreadCutoff, setUnreadCutoff] = useState<string | null>(null);

  const [incidentRows, setIncidentRows] = useState<IncidentRow[]>([]);
  const incidentRowsRef = useRef<IncidentRow[]>([]);
  useEffect(() => { incidentRowsRef.current = incidentRows; }, [incidentRows]);

  const [adding, setAdding] = useState(false);
  const [addCategory, setAddCategory] = useState<ReportCategory | null>(null);
  const [editingRow, setEditingRow] = useState<Row | null>(null);
  const [detailsRow, setDetailsRow] = useState<Row | null>(null);
  const [lightbox, setLightbox] = useState<{ photos: EventPhoto[]; index: number } | null>(null);
  const [fieldsByCategory, setFieldsByCategory] = useState<Record<string, CategoryField[]>>({});
  const cutoffCaptured = useRef<string | null>(null);
  const [formDate, setFormDate] = useState(operationalToday());
  const formDateInputRef = useRef<HTMLInputElement>(null);
  const [anchorDate, setAnchorDate] = useState(operationalToday());
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [incidentScope, setIncidentScope] = useState<PeriodScope>({ kind: "all" });
  const [showPeriodPicker, setShowPeriodPicker] = useState(false);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }

    const { data: assignRows } = await supabase
      .from("user_site_assignments")
      .select("site_id")
      .eq("user_id", meRow.id)
      .eq("status", "active");

    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  useEffect(() => {
    if (selectedSite) fetchReportCategories(supabase, selectedSite.id).then(setCategories);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedSite) fetchDeploymentPointsForSite(supabase, selectedSite.id).then(setDeploymentPoints);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (categories.length === 0) return;
    fetchAllCategoryFields(supabase, categories.map((c) => c.id)).then(setFieldsByCategory);
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedSite) return;
    if (cutoffCaptured.current === selectedSite.id) return;
    cutoffCaptured.current = selectedSite.id;
    (async () => {
      const userId = await getCurrentAppUserId(supabase);
      if (!userId) return;
      const cutoff = await getLastSeenAt(supabase, userId, selectedSite.id);
      setUnreadCutoff(cutoff);
      markSeenNow(supabase, userId, selectedSite.id);
    })();
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadRows = useCallback(async () => {
    if (!selectedSite) return;
    if (rowsRef.current.length === 0) setLoadingRows(true);

    const anchor = new Date(anchorDate + "T00:00:00");
    const from = new Date(anchor.getTime() - (FEED_DAYS - 1) * 86400000).toISOString().slice(0, 10);
    const { data: reports } = await supabase
      .from("daily_reports")
      .select("id")
      .eq("site_id", selectedSite.id)
      .gte("operational_date", from)
      .lte("operational_date", anchorDate);

    const reportIds = (reports ?? []).map((r: { id: string }) => r.id);
    if (reportIds.length === 0) { setRows([]); setLoadingRows(false); return; }

    const { data } = await supabase
      .from("daily_report_entries")
      .select("*, ref_report_categories(name_ar, code), users!daily_report_entries_reporter_id_fkey(full_name_ar, full_name), operator:operator_id(full_name)")
      .in("daily_report_id", reportIds)
      .order("entry_time", { ascending: false });

    type RawRow = DailyReportEntry & { ref_report_categories: { name_ar: string; code: string } | null; users: { full_name_ar: string; full_name: string | null } | null; operator: { full_name: string } | null };
    const list = (data ?? []) as unknown as RawRow[];
    const photoMap = await fetchAttachmentsForEntries(supabase, list.map((r) => r.id));

    setRows(
      list.map((r) => ({
        ...r,
        categoryName: r.ref_report_categories?.name_ar ?? "—",
        categoryCode: r.ref_report_categories?.code ?? "",
        photos: photoMap[r.id] ?? [],
        reporterName: r.operator?.full_name || r.users?.full_name_ar || "—",
        reporterNameEn: r.operator?.full_name || r.users?.full_name || r.users?.full_name_ar || "—",
      }))
    );
    setLoadingRows(false);
  }, [selectedSite, anchorDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadRows(); }, [loadRows]);

  const loadIncidents = useCallback(async () => {
    if (!selectedSite) return;
    let incQuery = supabase
      .from("incidents")
      .select("*, ref_incident_categories(name_ar), ref_incident_severities(name_ar, code), reporter:reported_by(full_name_ar)")
      .eq("site_id", selectedSite.id);
    if (incidentScope.kind === "month") {
      const { start, end } = monthBounds(incidentScope.year, incidentScope.month);
      incQuery = incQuery.gte("created_at", `${start}T00:00:00`).lte("created_at", `${end}T23:59:59`);
    }
    const { data } = await incQuery.order("created_at", { ascending: false });

    type RawIncident = Incident & {
      ref_incident_categories: { name_ar: string } | null;
      ref_incident_severities: { name_ar: string; code: string } | null;
      reporter: { full_name_ar: string } | null;
    };
    const list = (data ?? []) as unknown as RawIncident[];
    const photoMap = await fetchPhotosForIncidents(supabase, list.map((r) => r.id));

    setIncidentRows(
      list.map((r) => ({
        ...r,
        categoryName: r.ref_incident_categories?.name_ar ?? r.category_free_text ?? null,
        severityName: r.ref_incident_severities?.name_ar ?? null,
        severityCode: r.ref_incident_severities?.code ?? null,
        reporterDisplay: r.reported_by_display_name || r.reporter?.full_name_ar || "—",
        photos: photoMap[r.id] ?? [],
      }))
    );
  }, [selectedSite, incidentScope]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadIncidents(); }, [loadIncidents]);

  useLiveRefresh({
    name: "sm-daily-events",
    tables: ["daily_report_entries", "incidents", "attachments"],
    onRefresh: () => Promise.all([loadRows(), loadIncidents()]),
  });

  async function deleteRow(row: Row) {
    if (!confirm("متأكد من حذف الحدث دة؟")) return;
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    await supabase.from("attachments").delete().eq("entity_type", "daily_report_entry").eq("entity_id", row.id);
    await supabase.from("daily_report_entries").delete().eq("id", row.id);
  }

  async function assignCategory(row: Row, category: ReportCategory) {
    setRows((prev) =>
      prev.map((r) =>
        r.id === row.id
          ? { ...r, report_category_id: category.id, section_kind: category.section_kind, categoryCode: category.code, categoryName: category.name_ar }
          : r
      )
    );
    await supabase.from("daily_report_entries").update({ report_category_id: category.id, section_kind: category.section_kind }).eq("id", row.id);
  }

  async function assignPlace(row: Row, pointId: string | null, freeText: string | null) {
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, location_point_id: pointId, location_free: freeText } : r)));
    await supabase.from("daily_report_entries").update({ location_point_id: pointId, location_free: freeText }).eq("id", row.id);
  }

  async function assignStatus(row: Row, status: EntryStatus) {
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, entry_status: status } : r)));
    await supabase.from("daily_report_entries").update({ entry_status: status }).eq("id", row.id);
  }

  async function toggleAchievement(row: Row) {
    const next = !row.is_achievement;
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, is_achievement: next } : r)));
    await supabase.from("daily_report_entries").update({ is_achievement: next }).eq("id", row.id);
  }

  function summaryOf(row: Row): string {
    const catFields = fieldsByCategory[row.report_category_id] ?? [];
    if (row.counter_payload) {
      const fields = catFields.length > 0 ? catFields.map((f) => ({ key: f.field_key, label: f.label_ar })) : counterFieldsFor(row.categoryCode);
      return fields.map((f) => `${f.label}: ${row.counter_payload?.[f.key] ?? 0}`).join(" - ");
    }
    const customParts = catFields
      .map((f) => {
        const raw = row.custom_fields?.[f.field_key];
        if (raw === null || raw === undefined || raw === "") return null;
        const val = typeof raw === "boolean" ? (raw ? "نعم" : "لا") : String(raw);
        return `${f.label_ar}: ${val}`;
      })
      .filter((x): x is string => !!x);
    const parts = [row.description, [row.location_unit, row.location_building, row.location_free].filter(Boolean).join(" – "), ...customParts];
    return parts.filter(Boolean).join(" — ") || "—";
  }

  const showIncidentsOnly = categoryFilter === "__incidents__";
  const visibleRows = categoryFilter === "all" || showIncidentsOnly ? rows : rows.filter((r) => r.categoryCode === categoryFilter);

  const nowForScope = new Date();
  const isCurrentMonthScope =
    incidentScope.kind === "month" && incidentScope.year === nowForScope.getFullYear() && incidentScope.month === nowForScope.getMonth() + 1;
  const isPickedOtherMonth = incidentScope.kind === "month" && !isCurrentMonthScope;

  const reclassifyOptions: ReclassifyOption[] = useMemo(
    () =>
      categories
        .filter((c) => c.section_kind === "log" && c.export_target === "daily_report")
        .map((c) => ({ id: c.id, code: c.code, name_ar: c.name_ar, icon: categoryIconFor(c.code) })),
    [categories]
  );

  type FeedItem = { kind: "event"; time: string; row: Row } | { kind: "incident"; time: string; inc: IncidentRow };
  const eventItems: FeedItem[] = (showIncidentsOnly ? [] : visibleRows).map((r) => ({ kind: "event", time: r.entry_time ?? "", row: r }));
  const incidentItems: FeedItem[] =
    categoryFilter === "all" || showIncidentsOnly
      ? incidentRows.map((inc) => ({ kind: "incident", time: inc.incident_datetime ?? inc.created_at, inc }))
      : [];
  const feedItems: FeedItem[] = [...eventItems, ...incidentItems].sort((a, b) => (b.time || "").localeCompare(a.time || ""));

  const groups: { date: string; items: FeedItem[] }[] = [];
  feedItems.slice(0, feedLimit).forEach((item) => {
    const d = item.time ? item.time.slice(0, 10) : "—";
    let g = groups.find((g) => g.date === d);
    if (!g) { g = { date: d, items: [] }; groups.push(g); }
    g.items.push(item);
  });

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p></div>;

  return (
    <div dir="rtl" className="pb-24 relative min-h-screen">
      {(
        <div className="sticky z-10 bg-gray-200 px-4 pt-1 pb-2 transition-[top] duration-200 ease-out" style={{ top: headerH }}>
          <div className="flex items-center justify-around gap-1 mb-1.5 px-2 py-1 rounded-2xl bg-gradient-to-l from-brand-sky/45 to-brand-lime/45 backdrop-blur-md border border-white/60 shadow-sm">
              <button
                onClick={() => setShowReport(true)}
                className="flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-xl text-brand-900"
                aria-label="التقرير اليومي"
              >
                <FileSpreadsheet size={16} strokeWidth={1.75} />
                <span className="text-[8.5px] font-bold leading-none whitespace-nowrap">التقرير اليومي</span>
              </button>

              {incidentRows.length > 0 && (
                <button
                  onClick={() => setCategoryFilter((v) => (v === "__incidents__" ? "all" : "__incidents__"))}
                  className={`flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-xl ${showIncidentsOnly ? "text-red-700" : "text-red-600"}`}
                  aria-label="الحوادث"
                >
                  <AlertTriangle size={16} strokeWidth={1.75} className={showIncidentsOnly ? "fill-red-200" : undefined} />
                  <span className="text-[8.5px] font-bold leading-none whitespace-nowrap">حوادث</span>
                </button>
              )}

              <div className="w-px h-6 bg-brand-900/15 shrink-0" aria-hidden="true" />

              {!showIncidentsOnly && (
                <div className="relative shrink-0">
                  <button
                    onClick={() => setShowDayPicker((v) => !v)}
                    className="flex flex-col items-center justify-center gap-0.5 px-1 py-0.5 rounded-xl text-brand-900"
                    aria-label={`اختر يوم — دلوقتي ${new Date(anchorDate + "T00:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white/70 flex items-center justify-center text-[10px] font-bold text-brand-900">
                      {new Date(anchorDate + "T00:00:00").getDate()}
                    </span>
                    <span className="text-[8.5px] font-bold leading-none whitespace-nowrap">التاريخ</span>
                  </button>
                  {showDayPicker && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setShowDayPicker(false)} />
                      <div className="absolute left-0 top-[38px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-3">
                        <MiniCalendar
                          value={anchorDate}
                          max={operationalToday()}
                          onChange={(d) => { setAnchorDate(d); setShowDayPicker(false); }}
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
          </div>

          {showIncidentsOnly ? (
            <div className="flex gap-1.5 mt-2 overflow-x-auto pt-1">
              <button
                onClick={() => setCategoryFilter("all")}
                className="flex items-center gap-1 text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full bg-gray-100 text-gray-600 font-medium shrink-0"
              >
                <ChevronRight size={12} /> رجوع للأحداث
              </button>
              <button
                onClick={() => setIncidentScope({ kind: "all" })}
                className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full shrink-0 ${incidentScope.kind === "all" ? "bg-red-600 text-white font-bold" : "bg-red-50 text-red-600 font-medium"}`}
              >
                الكل
              </button>
              <button
                onClick={() => { const n = new Date(); setIncidentScope({ kind: "month", year: n.getFullYear(), month: n.getMonth() + 1 }); }}
                className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full shrink-0 ${isCurrentMonthScope ? "bg-red-600 text-white font-bold" : "bg-red-50 text-red-600 font-medium"}`}
              >
                هذا الشهر
              </button>
              <div className="relative shrink-0">
                <button
                  onClick={() => setShowPeriodPicker(true)}
                  className={`flex items-center gap-1 text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${isPickedOtherMonth ? "bg-red-600 text-white font-bold" : "bg-red-50 text-red-600 font-medium"}`}
                >
                  <CalendarRange size={12} /> {isPickedOtherMonth ? periodScopeLabel(incidentScope) : "اختار شهر"}
                </button>
                {showPeriodPicker && (
                  <PeriodPickerSheet
                    scope={incidentScope}
                    onPick={(s) => { setIncidentScope(s); setShowPeriodPicker(false); }}
                    onClose={() => setShowPeriodPicker(false)}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="flex gap-1.5 mt-2 overflow-x-auto pt-1">
              <button onClick={() => setCategoryFilter("all")} className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${categoryFilter === "all" ? "bg-brand-900 text-white font-medium" : "bg-gray-100 text-gray-500"}`}>الكل</button>
              {categories.map((c) => (
                <button key={c.id} onClick={() => setCategoryFilter(c.code)} className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${categoryFilter === c.code ? "bg-brand-900 text-white font-medium" : "bg-gray-100 text-gray-500"}`}>{c.name_ar}</button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="px-4 pt-3">

      {sites.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto">
          {sites.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSite(s)}
              className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSite?.id === s.id ? "bg-blue-50 text-blue-600" : "border border-gray-200 text-gray-500"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {adding && !addCategory && selectedSite && (
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative">
              <input
                ref={formDateInputRef}
                type="date"
                value={formDate}
                max={operationalToday()}
                onChange={(e) => setFormDate(e.target.value)}
                onClick={(e) => openNativePicker(e.currentTarget)}
                aria-label="اختر التاريخ"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                dir="ltr"
              />
              <button
                type="button"
                aria-label="اختر التاريخ"
                className="pointer-events-none flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-3 py-1.5"
              >
                <span className="text-[12px] font-bold text-brand-900">
                  {new Date(formDate).toLocaleDateString("ar-EG", { day: "numeric", month: "short" })}
                </span>
              </button>
            </div>
            {formDate !== operationalToday() && (
              <>
                <span className="text-[10px] px-2 py-1 rounded-full bg-amber-50 text-amber-700 font-medium">⏱ يوم فات</span>
                <button onClick={() => setFormDate(operationalToday())} className="text-[10px] text-blue-600 underline">اليوم</button>
              </>
            )}
          </div>
          <QuickEventForm
            categories={categories}
            siteId={selectedSite.id}
            operationalDate={formDate}
            onSaved={(created) => {
              setAdding(false);
              if (created && formDate === operationalToday()) {
                setRows((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
              }
              loadRows();
            }}
            onOpenCounter={(c) => setAddCategory(c)}
          />
          {categories.some((c) => c.section_kind === "counter" && c.code !== "car_counter") && (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-[11px] text-gray-400">أدوات إضافية لهذا الموقع</p>
              {categories.filter((c) => c.section_kind === "counter" && c.code !== "car_counter").map((c) => {
                const Icon = categoryIconFor(c.code);
                return (
                  <button
                    key={c.id}
                    onClick={() => setAddCategory(c)}
                    className="w-full flex items-center gap-3 bg-white border border-gray-100 shadow-sm rounded-2xl px-4 py-3.5 hover:shadow-md"
                  >
                    <Icon size={20} className="text-brand-900" />
                    <span className="text-sm font-bold text-brand-900">{c.name_ar}</span>
                  </button>
                );
              })}
            </div>
          )}
          <button onClick={() => setAdding(false)} aria-label="إلغاء" className="w-8 h-8 mt-3 mx-auto rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all">
            <X size={14} className="text-white" strokeWidth={2.5} />
          </button>
        </div>
      )}

      {adding && addCategory && selectedSite && (
        <div className="mb-4">
          <EventForm
            category={addCategory}
            siteId={selectedSite.id}
            operationalDate={formDate}
            onCancel={() => { setAddCategory(null); setAdding(false); }}
            onSaved={() => { setAddCategory(null); setAdding(false); loadRows(); }}
          />
        </div>
      )}

      {editingRow && selectedSite && (
        <div className="mb-4">
          <EventForm
            category={{ id: editingRow.report_category_id, code: editingRow.categoryCode, name: "", name_ar: editingRow.categoryName, section_kind: editingRow.section_kind, display_order: 0, site_id: null, export_target: "none" }}
            siteId={selectedSite.id}
            operationalDate={editingRow.entry_time ? editingRow.entry_time.slice(0, 10) : todayStr()}
            initialEntry={editingRow}
            onCancel={() => setEditingRow(null)}
            onSaved={(patch) => {
              setEditingRow(null);
              if (patch) {
                setRows((prev) =>
                  prev.map((r) =>
                    r.id === patch.id
                      ? {
                          ...r,
                          description: patch.counterPayload ? r.description : patch.description,
                          counter_payload: patch.counterPayload ?? r.counter_payload,
                          photos: [
                            ...r.photos,
                            ...patch.addedPhotoUrls.map((url, i) => ({ id: `opt-e${i}`, url, includeInReport: true })),
                          ],
                        }
                      : r
                  )
                );
              }
              loadRows();
            }}
          />
        </div>
      )}

      {detailsRow && selectedSite && (
        <div className="mb-4">
          <EntryDetailsForm
            entry={detailsRow}
            siteId={selectedSite.id}
            category={categories.find((c) => c.id === detailsRow.report_category_id) ?? {
              id: detailsRow.report_category_id, code: detailsRow.categoryCode, name: "", name_ar: detailsRow.categoryName,
              section_kind: detailsRow.section_kind, display_order: 0, site_id: null, export_target: "none",
            }}
            onCancel={() => setDetailsRow(null)}
            onSaved={(patch) => {
              setDetailsRow(null);
              setRows((prev) => prev.map((r) => (r.id === patch.id ? { ...r, ...patch } : r)));
            }}
          />
        </div>
      )}

      {!adding && !editingRow && !detailsRow && (
        loadingRows ? (
          <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-10">لا يوجد بيانات</p>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((g) => (
              <div key={g.date}>
                <p className="text-[11px] text-gray-400 text-center mb-2">{dateGroupLabel(g.date)}</p>
                <div className="flex flex-col gap-3">
                  {g.items.map((item) => {
                    if (item.kind === "incident") {
                      const inc = item.inc;
                      const badge = incidentStatusBadge(inc.status);
                      const tone: "success" | "warning" = inc.status === "approved" || inc.status === "sent" ? "success" : "warning";
                      const sev = severityBadge(inc.severityCode ?? undefined);
                      return (
                        <div
                          key={inc.id}
                          onClick={() => router.push(`/site-manager/incidents?open=${inc.id}`)}
                          className="cursor-pointer active:scale-[0.99] transition-transform"
                        >
                          <EventHistoryCard
                            variant="incident"
                            photoUrls={inc.photos}
                            categoryLabel={`🚨 حادث${inc.categoryName ? " · " + inc.categoryName : ""}`}
                            caption={inc.description || inc.categoryName || "حادث"}
                            timeLabel={relativeTime(inc.incident_datetime ?? inc.created_at)}
                            reporterName={inc.reporterDisplay}
                            statusBadge={{ label: badge.label, tone }}
                            badgeActions={
                              inc.severityName ? (
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${sev.className}`}>{inc.severityName}</span>
                              ) : undefined
                            }
                            currentCategoryCode="incident"
                            placeLabel={inc.location_free ?? null}
                          />
                        </div>
                      );
                    }

                    const row = item.row;
                    const isUnread = !!unreadCutoff && !!row.entry_time && new Date(row.entry_time).getTime() > new Date(unreadCutoff).getTime();
                    const placeLabel = deploymentPoints.find((p) => p.id === row.location_point_id)?.name ?? row.location_free ?? null;
                    const detailFieldKeys = new Set(["sys_responsibility", "sys_action", "sys_reporter", "sys_receiver"]);
                    const hasDetailFields = (fieldsByCategory[row.report_category_id] ?? []).some((f) => detailFieldKeys.has(f.field_key));
                    return (
                      <EventHistoryCard
                        key={row.id}
                        photoUrls={row.photos.map((p) => p.url)}
                        categoryLabel={row.categoryName}
                        caption={row.description || summaryOf(row)}
                        timeLabel={relativeTime(row.entry_time)}
                        unread={isUnread}
                        onPhotoClick={(i: number) => setLightbox({ photos: row.photos, index: i })}
                        reporterName={row.reporterName}
                        currentCategoryCode={row.categoryCode}
                        reclassifyOptions={reclassifyOptions}
                        onReclassify={(opt) => assignCategory(row, { id: opt.id, code: opt.code, name: "", name_ar: opt.name_ar, section_kind: "log", display_order: 0, site_id: null, export_target: "none" })}
                        placeOptions={deploymentPoints}
                        placeLabel={placeLabel}
                        onPlaceSelect={(pointId, freeText) => assignPlace(row, pointId, freeText)}
                        entryStatus={row.section_kind === "log" ? row.entry_status : undefined}
                        onStatusChange={row.section_kind === "log" ? (s) => assignStatus(row, s) : undefined}
                        onEdit={() => setEditingRow(row)}
                        onDelete={() => deleteRow(row)}
                        onDetails={hasDetailFields ? () => setDetailsRow(row) : undefined}
                        isAchievement={row.is_achievement}
                        onToggleAchievement={row.section_kind === "log" ? () => toggleAchievement(row) : undefined}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
            {feedItems.length > feedLimit && (
              <button
                onClick={() => setFeedLimit((n) => n + 12)}
                className="mx-auto mt-1 px-5 py-2.5 rounded-full bg-brand-900 text-white text-sm font-bold active:scale-95"
              >
                عرض المزيد ({feedItems.length - feedLimit})
              </button>
            )}
          </div>
        )
      )}

      {can("daily_events.create") && !adding && !editingRow && !detailsRow && (
        <button
          onClick={() => { setFormDate(operationalToday()); setAdding(true); }}
          className="fixed bottom-[46px] left-6 flex items-center gap-2 pr-4.5 pl-3.5 py-2.5 rounded-full shadow-lg active:scale-95 transition-transform"
          style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)", border: "1px solid #13182B" }}
        >
          <Plus size={20} className="text-brand-900" />
          <span className="text-[13px] font-bold text-brand-900">تسجيل حدث</span>
        </button>
      )}

      {lightbox && (
        <div onClick={() => setLightbox(null)} className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-6">
          {lightbox.photos.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightbox((lb) => lb && { ...lb, index: (lb.index - 1 + lb.photos.length) % lb.photos.length }); }}
              className="absolute right-4 text-white"
            >
              <ChevronRight size={28} />
            </button>
          )}
          <img src={lightbox.photos[lightbox.index].url} alt="" className="max-w-full max-h-full rounded-xl" />
          {lightbox.photos.length > 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setLightbox((lb) => lb && { ...lb, index: (lb.index + 1) % lb.photos.length }); }}
              className="absolute left-4 text-white"
            >
              <ChevronLeft size={28} />
            </button>
          )}
          <button onClick={() => setLightbox(null)} className="absolute top-6 left-6 text-white"><X size={24} /></button>
        </div>
      )}
      {showReport && (
        <div className="fixed inset-0 bg-white z-[150] overflow-y-auto">
          <DailyReportReviewContent onClose={() => setShowReport(false)} />
        </div>
      )}

      </div>
    </div>
  );
}
