"use client";

import { useState,useEffect,useCallback,useRef,useMemo } from "react";
import dynamic from "next/dynamic";
import { Plus,AlertTriangle,X,FileSpreadsheet } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { operationalToday } from "@/lib/utils/operationalDay";
import { useHeaderHeight } from "@/lib/utils/useHeaderHeight";
import { fetchReportCategories,ReportCategory,counterFieldsFor,fetchAllCategoryFields,CategoryField,categoryIconFor } from "@/lib/utils/dailyEvents";
import EventForm from "@/components/daily-events/EventForm";
import QuickEventForm from "@/components/daily-events/QuickEventForm";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import EventHistoryCard,{ ReclassifyOption } from "@/components/daily-events/EventHistoryCard";
import { useActiveOperator,useActiveOperatorControls } from "@/components/opc/ActiveOperatorProvider";
import { fetchDeploymentPointsForSite,fetchPhotosForIncidents,incidentStatusBadge,severityBadge,type Incident } from "@/lib/utils/incidents";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import type { DailyReportEntry,EntryStatus } from "@/lib/utils/dailyEvents";
import { openNativePicker } from "@/lib/utils/nativePicker";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
const DailyReportReviewContent = dynamic(() => import("@/components/daily-events/DailyReportReviewContent"), { ssr: false });

type Site = { id: string; name: string };

type IncidentRow = Incident & {
  categoryName: string | null;
  severityName: string | null;
  severityCode: string | null;
  reporterDisplay: string;
  photos: string[];
};

type HistoryRow = {
  id: string;
  entry_time: string | null;
  description: string | null;
  location_free: string | null;
  location_point_id: string | null;
  entry_status: string | null;
  counter_payload: Record<string, number> | null;
  custom_fields: Record<string, unknown> | null;
  report_category_id: string;
  categoryName: string;
  categoryCode: string;
  photoUrls: string[];
  reporterName: string;
  reporterNameEn: string;
  is_achievement: boolean;
};
export default function OpcDailyEventsPage() {
  const supabase = createClient();
  const { operator } = useActiveOperator();
  const { selectSite } = useActiveOperatorControls();
  const { headerH } = useHeaderHeight();

  const [sites, setSites] = useState<Site[]>([]);
  const [feedLimit, setFeedLimit] = useState(12);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);

  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [adding, setAdding] = useState(false);
  const [activeCategory, setActiveCategory] = useState<ReportCategory | null>(null);

  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [incidentRows, setIncidentRows] = useState<IncidentRow[]>([]);
  const [showIncidentsOnly, setShowIncidentsOnly] = useState(false);
  const [fieldsByCategory, setFieldsByCategory] = useState<Record<string, CategoryField[]>>({});
  const [deploymentPoints, setDeploymentPoints] = useState<{ id: string; name: string }[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [opcTier, setOpcTier] = useState<string | null>(null);
  const { has: hasCap } = useCapabilities();
  const { can, canSeeHref, managed } = useScreenAccess();
  const [editingRow, setEditingRow] = useState<HistoryRow | null>(null);
  const [formDate, setFormDate] = useState("");
  const formDateInputRef = useRef<HTMLInputElement>(null);
  const [anchorDate, setAnchorDate] = useState("");
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [showReport, setShowReport] = useState(false);

  const today = operationalToday();
  useEffect(() => {
    if (!formDate) setFormDate(today);
    if (!anchorDate) setAnchorDate(today);
  }, [today, formDate, anchorDate]);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();

    if (!meRow) { setSites([]); setLoadingSites(false); return; }
    setMeId(meRow.id);

    const { data: assignRows } = await supabase
      .from("user_site_assignments")
      .select("site_id")
      .eq("user_id", meRow.id)
      .eq("status", "active");

    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    if (ids.length === 0) { setSites([]); setLoadingSites(false); return; }

    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length === 1) setSelectedSite(list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);
  useEffect(() => { if (selectedSite) selectSite(selectedSite.id); }, [selectedSite, selectSite]);

  useEffect(() => {
    if (!meId || !selectedSite) { setOpcTier(null); return; }
    supabase
      .from("user_site_assignments")
      .select("opc_tier")
      .eq("user_id", meId)
      .eq("site_id", selectedSite.id)
      .eq("status", "active")
      .maybeSingle()
      .then(({ data }) => setOpcTier((data?.opc_tier as string | null) ?? null));
  }, [meId, selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  const isOpcManager = operator ? operator.role === "manager" : opcTier === "manager";

  const sId = selectedSite?.id;
  const capReclassify = hasCap("daily_events.reclassify", sId);
  const capPlace      = hasCap("daily_events.place", sId);
  const capStatus     = hasCap("daily_events.status", sId);
  const capEdit       = hasCap("daily_events.edit", sId);
  const capDelete     = hasCap("daily_events.delete", sId);

  const reclassifyOptions: ReclassifyOption[] = useMemo(
    () =>
      categories
        .filter((c) => c.section_kind === "log" && c.export_target === "daily_report")
        .map((c) => ({ id: c.id, code: c.code, name_ar: c.name_ar, icon: categoryIconFor(c.code) })),
    [categories]
  );

  type FeedItem =
    | { kind: "event"; time: string; h: HistoryRow }
    | { kind: "incident"; time: string; inc: IncidentRow };
  const feedItems: FeedItem[] = useMemo(() => {
    const events: FeedItem[] = showIncidentsOnly
      ? []
      : history.map((h) => ({ kind: "event" as const, time: h.entry_time ?? "", h }));
    const incs: FeedItem[] = incidentRows.map((inc) => ({
      kind: "incident" as const,
      time: inc.incident_datetime ?? inc.created_at ?? "",
      inc,
    }));
    return [...events, ...incs].sort((a, b) => (b.time || "").localeCompare(a.time || ""));
  }, [history, incidentRows, showIncidentsOnly]);

  const loadCategories = useCallback(async () => {
    if (!selectedSite) return;
    const cats = await fetchReportCategories(supabase, selectedSite.id);
    setCategories(cats);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadCategories(); }, [loadCategories]);

  useEffect(() => {
    if (categories.length === 0) return;
    fetchAllCategoryFields(supabase, categories.map((c) => c.id)).then(setFieldsByCategory);
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedSite) return;
    fetchDeploymentPointsForSite(supabase, selectedSite.id).then(setDeploymentPoints);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadHistory = useCallback(async () => {
    if (!selectedSite) return;
    setLoadingHistory(true);
    const anchor = new Date(anchorDate + "T00:00:00");
    const startStr = new Date(anchor.getTime() - 13 * 86400000).toISOString().slice(0, 10);

    const { data } = await supabase
      .from("daily_report_entries")
      .select("id, entry_time, description, location_free, location_point_id, entry_status, counter_payload, custom_fields, report_category_id, is_achievement, daily_reports!inner(site_id, operational_date), ref_report_categories(name_ar, code), users!daily_report_entries_reporter_id_fkey(full_name_ar, full_name), operator:operator_id(full_name)")
      .eq("daily_reports.site_id", selectedSite.id)
      .gte("daily_reports.operational_date", startStr)
      .lte("daily_reports.operational_date", anchorDate)
      .order("entry_time", { ascending: false })
      .limit(60);

    type Row = {
      id: string;
      entry_time: string | null;
      description: string | null;
      location_free: string | null;
      location_point_id: string | null;
      entry_status: string | null;
      counter_payload: Record<string, number> | null;
      custom_fields: Record<string, unknown> | null;
      report_category_id: string;
      is_achievement: boolean;
      ref_report_categories: { name_ar: string; code: string } | null;
      users: { full_name_ar: string; full_name: string | null } | null;
      operator: { full_name: string } | null;
    };
    const rows = (data ?? []) as unknown as Row[];

    const ids = rows.map((r) => r.id);
    const photosByEntry: Record<string, string[]> = {};
    if (ids.length > 0) {
      const { data: atts } = await supabase
        .from("attachments")
        .select("entity_id, file_url")
        .eq("entity_type", "daily_report_entry")
        .in("entity_id", ids)
        .order("created_at", { ascending: true });
      (atts ?? []).forEach((a: { entity_id: string; file_url: string }) => {
        (photosByEntry[a.entity_id] ??= []).push(a.file_url);
      });
    }

    setHistory(
      rows.map((r) => ({
        id: r.id,
        entry_time: r.entry_time,
        description: r.description,
        location_free: r.location_free,
        location_point_id: r.location_point_id,
        entry_status: r.entry_status,
        counter_payload: r.counter_payload,
        custom_fields: r.custom_fields,
        report_category_id: r.report_category_id,
        categoryName: r.ref_report_categories?.name_ar ?? "—",
        categoryCode: r.ref_report_categories?.code ?? "",
        photoUrls: photosByEntry[r.id] ?? [],
        reporterName: r.operator?.full_name || r.users?.full_name_ar || "—",
        reporterNameEn: r.operator?.full_name || r.users?.full_name || r.users?.full_name_ar || "—",
        is_achievement: r.is_achievement,
      }))
    );
    setLoadingHistory(false);
  }, [selectedSite, anchorDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const loadIncidents = useCallback(async () => {
    if (!selectedSite) return;
    const since = new Date(Date.now() - 45 * 86400000).toISOString();
    const { data } = await supabase
      .from("incidents")
      .select("*, ref_incident_categories(name_ar), ref_incident_severities(name_ar, code), reporter:reported_by(full_name_ar)")
      .eq("site_id", selectedSite.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false });
    type Raw = Incident & {
      ref_incident_categories: { name_ar: string } | null;
      ref_incident_severities: { name_ar: string; code: string } | null;
      reporter: { full_name_ar: string } | null;
    };
    const list = (data ?? []) as unknown as Raw[];
    const photoMap = await fetchPhotosForIncidents(supabase, list.map((r) => r.id));
    setIncidentRows(list.map((r) => ({
      ...r,
      categoryName: r.ref_incident_categories?.name_ar ?? r.category_free_text ?? null,
      severityName: r.ref_incident_severities?.name_ar ?? null,
      severityCode: r.ref_incident_severities?.code ?? null,
      reporterDisplay: r.reported_by_display_name || r.reporter?.full_name_ar || "—",
      photos: photoMap[r.id] ?? [],
    })));
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadIncidents(); }, [loadIncidents]);
  const loadIncidentsRef = useRef(loadIncidents);
  useEffect(() => { loadIncidentsRef.current = loadIncidents; }, [loadIncidents]);

  useLiveRefresh({
    name: "opc-daily-events",
    tables: ["daily_report_entries", "incidents", "attachments"],
    onRefresh: () => Promise.all([loadHistory(), loadIncidents()]),
  });

  async function assignCategory(row: HistoryRow, opt: ReclassifyOption) {
    setHistory((prev) => prev.map((r) => (r.id === row.id ? { ...r, report_category_id: opt.id, categoryCode: opt.code, categoryName: opt.name_ar } : r)));
    await supabase.from("daily_report_entries").update({ report_category_id: opt.id }).eq("id", row.id);
  }

  async function assignPlace(row: HistoryRow, pointId: string | null, freeText: string | null) {
    setHistory((prev) => prev.map((r) => (r.id === row.id ? { ...r, location_point_id: pointId, location_free: freeText } : r)));
    await supabase.from("daily_report_entries").update({ location_point_id: pointId, location_free: freeText }).eq("id", row.id);
  }

  async function assignStatus(row: HistoryRow, status: EntryStatus) {
    setHistory((prev) => prev.map((r) => (r.id === row.id ? { ...r, entry_status: status } : r)));
    await supabase.from("daily_report_entries").update({ entry_status: status }).eq("id", row.id);
  }

  async function toggleAchievement(row: HistoryRow) {
    const next = !row.is_achievement;
    setHistory((prev) => prev.map((r) => (r.id === row.id ? { ...r, is_achievement: next } : r)));
    await supabase.from("daily_report_entries").update({ is_achievement: next }).eq("id", row.id);
  }

  async function deleteRow(row: HistoryRow) {
    if (!confirm("متأكد من حذف الحدث دة؟")) return;
    setHistory((prev) => prev.filter((r) => r.id !== row.id));
    await supabase.from("attachments").delete().eq("entity_type", "daily_report_entry").eq("entity_id", row.id);
    await supabase.from("daily_report_entries").delete().eq("id", row.id);
  }

  function summaryOf(row: HistoryRow): string {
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
    return [row.description, row.location_free, ...customParts].filter(Boolean).join(" - ") || "—";
  }

  if (loadingSites) {
    return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  }

  if (sites.length === 0) {
    return (
      <div dir="rtl" className="px-4 pt-10 text-center">
        <p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p>
      </div>
    );
  }

  if (!selectedSite) {
    return (
      <div dir="rtl" className="px-4 pt-6">
        <h1 className="text-lg font-bold text-gray-900 mb-4">اختر الموقع</h1>
        <div className="flex flex-col gap-2">
          {sites.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSite(s)}
              className="text-right bg-white border border-gray-100 rounded-xl px-4 py-3 shadow-sm hover:shadow-md"
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="pb-24 relative min-h-screen">
      {!adding && !activeCategory && (
        <div className="sticky z-10 bg-gray-200 px-4 pt-1 pb-2 transition-[top] duration-200 ease-out" style={{ top: headerH }}>
          <div className="flex items-center justify-between mb-1.5">
            <h1 className="text-[14px] font-bold text-gray-900">الأحداث اليومية</h1>
            <div className="flex items-center gap-2">
              {(managed ? canSeeHref("/opc/daily-report") : isOpcManager) && (
                <button
                  onClick={() => setShowReport(true)}
                  className="flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded-xl text-brand-900"
                  aria-label="التقرير اليومي"
                >
                  <FileSpreadsheet size={16} />
                  <span className="text-[8.5px] font-bold leading-none whitespace-nowrap">التقرير</span>
                </button>
              )}
              <div className="relative">
              <button onClick={() => setShowDayPicker((v) => !v)} className="flex items-center gap-1.5" aria-label="اختر يوم">
                <span className="text-[11px] text-gray-500">
                  {new Date(anchorDate + "T00:00:00").toLocaleDateString("ar-EG", { month: "long", year: "numeric" })}
                </span>
                <span
                  className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-[13px] font-bold text-brand-900"
                  style={{ background: "linear-gradient(135deg, #7EC6EE, #CEDA51)" }}
                >
                  {new Date(anchorDate + "T00:00:00").getDate()}
                </span>
              </button>
              {showDayPicker && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowDayPicker(false)} />
                  <div className="absolute left-0 top-[38px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-3">
                    <MiniCalendar
                      value={anchorDate}
                      max={today}
                      onChange={(d) => { setAnchorDate(d); setShowDayPicker(false); }}
                    />
                  </div>
                </>
              )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="px-4 pt-3">
      {sites.length > 1 && (
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs text-gray-500">{selectedSite.name}</p>
          <button onClick={() => setSelectedSite(null)} className="text-xs text-blue-600">تغيير الموقع</button>
        </div>
      )}

      {adding && !activeCategory && (
        <div className="mb-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative">
              <input
                ref={formDateInputRef}
                type="date"
                value={formDate}
                max={today}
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
                  {new Date(formDate || today).toLocaleDateString("ar-EG", { day: "numeric", month: "short" })}
                </span>
              </button>
            </div>
            {formDate && formDate !== today && (
              <>
                <span className="text-[10px] px-2 py-1 rounded-full bg-amber-50 text-amber-700 font-medium">⏱ يوم فات</span>
                <button onClick={() => setFormDate(today)} className="text-[10px] text-blue-600 underline">اليوم</button>
              </>
            )}
          </div>
          <QuickEventForm
            categories={categories}
            siteId={selectedSite.id}
            operationalDate={formDate || today}
            onSaved={() => { setAdding(false); loadHistory(); }}
            onOpenCounter={(c) => setActiveCategory(c)}
          />
          {categories.some((c) => c.section_kind === "counter" && c.code !== "car_counter") && (
            <div className="mt-3 flex flex-col gap-2">
              <p className="text-[11px] text-gray-400">أدوات إضافية لهذا الموقع</p>
              {categories.filter((c) => c.section_kind === "counter" && c.code !== "car_counter").map((c) => {
                const Icon = categoryIconFor(c.code);
                return (
                  <button
                    key={c.id}
                    onClick={() => setActiveCategory(c)}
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

      {activeCategory && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setActiveCategory(null)} />
          <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
            <EventForm
              category={activeCategory}
              siteId={selectedSite.id}
              operationalDate={formDate || today}
              onCancel={() => setActiveCategory(null)}
              onSaved={() => { setActiveCategory(null); setAdding(false); loadHistory(); }}
            />
          </div>
        </div>
      )}

      {editingRow && selectedSite && (() => {
        const cat = categories.find((c) => c.id === editingRow.report_category_id);
        if (!cat) return null;
        return (
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
            <div className="absolute inset-0 bg-black/50" onClick={() => setEditingRow(null)} />
            <div className="relative w-full max-w-md max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
              <EventForm
                category={cat}
                siteId={selectedSite.id}
                operationalDate={editingRow.entry_time ? editingRow.entry_time.slice(0, 10) : (formDate || today)}
                initialEntry={{ id: editingRow.id, description: editingRow.description, counter_payload: editingRow.counter_payload } as DailyReportEntry}
                onCancel={() => setEditingRow(null)}
                onSaved={(patch) => {
                  setEditingRow(null);
                  if (patch) {
                    setHistory((prev) => prev.map((r) => (r.id === patch.id
                      ? { ...r, description: patch.counterPayload ? r.description : patch.description, counter_payload: patch.counterPayload ?? r.counter_payload }
                      : r)));
                  }
                  loadHistory();
                }}
              />
            </div>
          </div>
        );
      })()}

      {!adding && !activeCategory && !editingRow && (
        <>
          {(history.length > 0 || incidentRows.length > 0) && (
            <div className="flex gap-1.5 mb-3 overflow-x-auto">
              <button onClick={() => setShowIncidentsOnly(false)}
                className={`text-[11px] whitespace-nowrap px-3 py-1.5 rounded-full font-medium ${!showIncidentsOnly ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-500"}`}>
                الكل
              </button>
              {incidentRows.length > 0 && (
                <button onClick={() => setShowIncidentsOnly(true)}
                  className={`flex items-center gap-1 text-[11px] whitespace-nowrap px-3 py-1.5 rounded-full font-medium ${showIncidentsOnly ? "bg-red-600 text-white" : "bg-red-50 text-red-600"}`}>
                  <AlertTriangle size={13} /> حوادث ({incidentRows.length})
                </button>
              )}
            </div>
          )}
          <div className="flex flex-col gap-4">
            {loadingHistory ? (
              <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
            ) : feedItems.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">لا يوجد بيانات</p>
            ) : (
              feedItems.slice(0, feedLimit).map((item) => {
                if (item.kind === "incident") {
                  const inc = item.inc;
                  const badge = incidentStatusBadge(inc.status);
                  const sev = severityBadge(inc.severityCode ?? undefined);
                  return (
                    <EventHistoryCard
                      key={`inc-${inc.id}`}
                      variant="incident"
                      photoUrls={inc.photos}
                      categoryLabel={`🚨 حادث${inc.categoryName ? " · " + inc.categoryName : ""}`}
                      caption={inc.description || inc.categoryName || "حادث"}
                      timeLabel={
                        inc.incident_datetime
                          ? new Date(inc.incident_datetime).toLocaleString("ar-EG", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                          : "—"
                      }
                      reporterName={inc.reporterDisplay}
                      statusBadge={{ label: badge.label, tone: inc.status === "approved" || inc.status === "sent" ? "success" : "warning" }}
                      badgeActions={inc.severityName ? (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${sev.className}`}>{inc.severityName}</span>
                      ) : undefined}
                      currentCategoryCode="incident"
                      placeLabel={inc.location_free ?? null}
                    />
                  );
                }
                const h = item.h;
                return (
                  <EventHistoryCard
                    key={h.id}
                    photoUrls={h.photoUrls}
                    categoryLabel={h.categoryName}
                    caption={h.description || summaryOf(h)}
                    timeLabel={
                      h.entry_time
                        ? new Date(h.entry_time).toLocaleString("ar-EG", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                        : "-"
                    }
                    statusBadge={h.entry_status ? { label: h.entry_status, tone: h.entry_status === "DONE" ? "success" : "warning" } : undefined}
                    reporterName={h.reporterName}
                    currentCategoryCode={h.categoryCode}
                    placeLabel={deploymentPoints.find((p) => p.id === h.location_point_id)?.name ?? h.location_free ?? null}
                    reclassifyOptions={capReclassify && reclassifyOptions.some((o) => o.code === h.categoryCode) ? reclassifyOptions : undefined}
                    onReclassify={capReclassify ? (opt) => assignCategory(h, opt) : undefined}
                    placeOptions={capPlace ? deploymentPoints : undefined}
                    onPlaceSelect={capPlace ? (pointId, freeText) => assignPlace(h, pointId, freeText) : undefined}
                    entryStatus={capStatus ? ((h.entry_status as EntryStatus | null) ?? undefined) : undefined}
                    onStatusChange={capStatus ? (s) => assignStatus(h, s) : undefined}
                    onEdit={capEdit ? () => setEditingRow(h) : undefined}
                    onDelete={capDelete ? () => deleteRow(h) : undefined}
                    isAchievement={h.is_achievement}
                    onToggleAchievement={() => toggleAchievement(h)}
                  />
                );
              })
            )}
            {feedItems.length > feedLimit && (
              <button
                onClick={() => setFeedLimit((n) => n + 12)}
                className="mx-auto mt-1 px-5 py-2.5 rounded-full bg-brand-900 text-white text-sm font-bold active:scale-95"
              >
                عرض المزيد ({feedItems.length - feedLimit})
              </button>
            )}
          </div>
        </>
      )}

      {can("daily_events.create") && !adding && !activeCategory && !editingRow && (
        <button
          onClick={() => { setFormDate(today); setAdding(true); }}
          className="fixed bottom-[46px] left-6 flex items-center gap-2 pr-4.5 pl-3.5 py-2.5 rounded-full shadow-lg active:scale-95 transition-transform"
          style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)", border: "1px solid #13182B" }}
        >
          <Plus size={20} className="text-brand-900" />
          <span className="text-[13px] font-bold text-brand-900">تسجيل حدث</span>
        </button>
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
