"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { operationalToday } from "@/lib/utils/operationalDay";
import { useHeaderHeight } from "@/lib/utils/useHeaderHeight";
import { fetchReportCategories,ReportCategory,counterFieldsFor,fetchAllCategoryFields,CategoryField } from "@/lib/utils/dailyEvents";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import EventHistoryCard from "@/components/daily-events/EventHistoryCard";
import { fetchDeploymentPointsForSite,fetchPhotosForIncidents,incidentStatusBadge,severityBadge,type Incident } from "@/lib/utils/incidents";
import { AlertTriangle } from "lucide-react";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";


type Site = { id: string; name: string };

type IncidentRow = Incident & {
  categoryName: string | null;
  severityName: string | null;
  severityCode: string | null;
  reporterDisplay: string;
  photos: string[];
};

type FeedRow = {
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
};

const FEED_DAYS = 14;

export default function TopManagementDailyEventsPage() {
  const supabase = createClient();
  const { headerH } = useHeaderHeight();

  const [sites, setSites] = useState<Site[]>([]);
  const [feedLimit, setFeedLimit] = useState(12);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);

  const [anchorDate, setAnchorDate] = useState(operationalToday());
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [rows, setRows] = useState<FeedRow[]>([]);
  const [incidentRows, setIncidentRows] = useState<IncidentRow[]>([]);
  const [showIncidentsOnly, setShowIncidentsOnly] = useState(false);
  const [loadingRows, setLoadingRows] = useState(false);
  const [siteSearch, setSiteSearch] = useState("");
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number } | null>(null);
  const [fieldsByCategory, setFieldsByCategory] = useState<Record<string, CategoryField[]>>({});
  const [deploymentPoints, setDeploymentPoints] = useState<{ id: string; name: string }[]>([]);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data } = await supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar");
    const list = (data ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedSite) return;
    fetchDeploymentPointsForSite(supabase, selectedSite.id).then(setDeploymentPoints);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  useEffect(() => {
    if (selectedSite) fetchReportCategories(supabase, selectedSite.id).then(setCategories);
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (categories.length === 0) return;
    fetchAllCategoryFields(supabase, categories.map((c) => c.id)).then(setFieldsByCategory);
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadRows = useCallback(async () => {
    if (!selectedSite) return;
    setLoadingRows(true);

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

    type Raw = FeedRow & { id: string; ref_report_categories: { name_ar: string; code: string } | null; users: { full_name_ar: string; full_name: string | null } | null; operator: { full_name: string } | null };
    const list = ((data ?? []) as unknown as Raw[]);

    const ids = list.map((r) => r.id);
    const photoMap: Record<string, string[]> = {};
    if (ids.length > 0) {
      const { data: atts } = await supabase
        .from("attachments")
        .select("entity_id, file_url")
        .eq("entity_type", "daily_report_entry")
        .in("entity_id", ids)
        .order("created_at", { ascending: true });
      (atts ?? []).forEach((a: { entity_id: string; file_url: string }) => {
        (photoMap[a.entity_id] ??= []).push(a.file_url);
      });
    }

    setRows(
      list.map((r) => ({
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
        photoUrls: photoMap[r.id] ?? [],
        reporterName: r.operator?.full_name || r.users?.full_name_ar || "—",
        reporterNameEn: r.operator?.full_name || r.users?.full_name || r.users?.full_name_ar || "—",
      }))
    );
    setLoadingRows(false);
  }, [selectedSite, anchorDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadRows(); }, [loadRows]);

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

  useLiveRefresh({
    name: "tm-daily-events",
    tables: ["daily_report_entries", "incidents", "attachments"],
    onRefresh: () => Promise.all([loadRows(), loadIncidents()]),
  });

  function summaryOf(row: FeedRow): string {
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

  const visibleRows = categoryFilter === "all" ? rows : rows.filter((r) => r.categoryCode === categoryFilter);

  type FeedItem =
    | { kind: "event"; time: string; row: FeedRow }
    | { kind: "incident"; time: string; inc: IncidentRow };
  const feedItems: FeedItem[] = [
    ...(showIncidentsOnly ? [] : visibleRows).map((row) => ({ kind: "event" as const, time: row.entry_time ?? "", row })),
    ...incidentRows.map((inc) => ({ kind: "incident" as const, time: inc.incident_datetime ?? inc.created_at ?? "", inc })),
  ].sort((a, b) => (b.time || "").localeCompare(a.time || ""));
  const filteredSites = siteSearch ? sites.filter((s) => s.name.includes(siteSearch)) : sites;

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;

  return (
    <div dir="rtl" className="pb-24 relative min-h-screen">
      <div className="sticky z-10 bg-gray-50 px-4 pt-3 pb-2 transition-[top] duration-200 ease-out" style={{ top: headerH }}>
        <div className="flex items-center justify-between mb-1.5">
          <div>
            <h1 className="text-[14px] font-bold text-gray-900">أحداث المواقع</h1>
            <p className="text-[10px] text-gray-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
              <span className="text-emerald-600 font-medium">مباشر</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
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
                      max={operationalToday()}
                      onChange={(d) => { setAnchorDate(d); setShowDayPicker(false); }}
                    />
                  </div>
                </>
              )}
            </div>
            </div>
        </div>

        <div className="flex gap-1.5 mb-2 overflow-x-auto items-center">
          {filteredSites.slice(0, 8).map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSite(s)}
              className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${selectedSite?.id === s.id ? "bg-brand-900 text-white font-medium" : "bg-gray-100 text-gray-500"}`}
            >
              {s.name}
            </button>
          ))}
          {sites.length > 8 && (
            <input
              value={siteSearch}
              onChange={(e) => setSiteSearch(e.target.value)}
              placeholder="بحث عن موقع..."
              className="text-[10.5px] border border-gray-200 rounded-full px-2.5 py-1 w-24 bg-white"
            />
          )}
        </div>

        <div className="flex gap-1.5 mt-2 overflow-x-auto pt-1">
          <button onClick={() => { setCategoryFilter("all"); setShowIncidentsOnly(false); }} className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${categoryFilter === "all" && !showIncidentsOnly ? "bg-brand-900 text-white font-medium" : "bg-gray-100 text-gray-500"}`}>الكل</button>
          {incidentRows.length > 0 && (
            <button onClick={() => setShowIncidentsOnly((v) => !v)} className={`flex items-center gap-1 text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full font-medium ${showIncidentsOnly ? "bg-red-600 text-white" : "bg-red-50 text-red-600"}`}>
              <AlertTriangle size={12} /> حوادث ({incidentRows.length})
            </button>
          )}
          {categories.map((c) => (
            <button key={c.id} onClick={() => { setCategoryFilter(c.code); setShowIncidentsOnly(false); }} className={`text-[10.5px] whitespace-nowrap px-2.5 py-1 rounded-full ${categoryFilter === c.code && !showIncidentsOnly ? "bg-brand-900 text-white font-medium" : "bg-gray-100 text-gray-500"}`}>{c.name_ar}</button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-3 flex flex-col gap-3">
        {loadingRows ? (
          <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
        ) : feedItems.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-10">لا يوجد بيانات</p>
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
                  onPhotoClick={(i) => setLightbox({ photos: inc.photos, index: i })}
                />
              );
            }
            const row = item.row;
            return (
              <EventHistoryCard
                key={row.id}
                photoUrls={row.photoUrls}
                categoryLabel={row.categoryName}
                caption={row.description || summaryOf(row)}
                timeLabel={
                  row.entry_time
                    ? new Date(row.entry_time).toLocaleString("ar-EG", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
                    : "-"
                }
                statusBadge={row.entry_status ? { label: row.entry_status, tone: row.entry_status === "DONE" ? "success" : "warning" } : undefined}
                reporterName={row.reporterName}
                currentCategoryCode={row.categoryCode}
                placeLabel={deploymentPoints.find((p) => p.id === row.location_point_id)?.name ?? row.location_free ?? null}
                onPhotoClick={(i) => setLightbox({ photos: row.photoUrls, index: i })}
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

      {lightbox && (
        <div onClick={() => setLightbox(null)} className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-6">
          <img src={lightbox.photos[lightbox.index]} alt="" className="max-w-full max-h-full rounded-xl" />
        </div>
      )}
    </div>
  );
}
