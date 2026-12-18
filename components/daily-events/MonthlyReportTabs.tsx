"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchMonthlyReportData,dailyReportSheetSorter,MonthlyReportData,MonthlyReportEntry } from "@/lib/utils/dailyReportExcel";
import { counterFieldsFor,entryStatusColor,CategoryField } from "@/lib/utils/dailyEvents";

const NAVY = "#0E1A2C";
const LIME = "#C4DA00";
const UNIT_BLUE = "#0070C0";
const BUILDING_GREEN = "#00B050";
const ZONE_AMBER = "#FFC000";
const HOUR_RED = "#FF0000";
const DAY_YELLOW = "#FFFF00";

const LOG_LABELS: Record<string, { place: string; timing: string; desc: string; status: string; hasEndTime: boolean }> = {
  daily_damaged: { place: "مكان العطل", timing: "توقيت إكتشاف العطل", desc: "وصف العطل", status: "موقف العطل", hasEndTime: true },
  client_complaints: { place: "مكان المخالفة / الشكوى", timing: "توقيت المخالفة / الشكوى", desc: "وصف المخالفة / الشكوى", status: "موقف الشكوى", hasEndTime: false },
  lost_found: { place: "مكان المخالفة", timing: "توقيت المخالفة", desc: "وصف المخالفة / الشكوى", status: "موقف الشكوى", hasEndTime: false },
  general: { place: "مكان الحدث", timing: "توقيت الحدث", desc: "وصف الحدث", status: "الموقف", hasEndTime: false },
};
const DEFAULT_LOG_LABELS = { place: "المكان", timing: "التوقيت", desc: "الوصف", status: "الموقف", hasEndTime: false };

const th = (bg: string, color = "#fff"): React.CSSProperties => ({
  background: bg,
  color,
  fontSize: 11,
  fontWeight: 700,
  padding: "6px 8px",
  border: "1px solid #d9d9d9",
  whiteSpace: "nowrap",
});
const seqTh: React.CSSProperties = { ...th(NAVY), position: "sticky", right: 0, zIndex: 2 };
const td: React.CSSProperties = {
  fontSize: 12,
  padding: "6px 8px",
  border: "1px solid #eee",
  textAlign: "center",
  whiteSpace: "nowrap",
};
const seqTd: React.CSSProperties = { ...td, background: LIME, fontWeight: 700, position: "sticky", right: 0 };

export default function MonthlyReportTabs({
  siteId,
  siteName,
  year,
  month,
  onlyCategory,
  scope = "daily",
}: {
  siteId: string;
  siteName: string;
  year: number;
  month: number;
  onlyCategory?: string;
  scope?: "daily" | "operations" | "all";
}) {
  const supabase = createClient();
  const [data, setData] = useState<MonthlyReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(onlyCategory ?? "");
  const [lightbox, setLightbox] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await fetchMonthlyReportData(supabase, siteId, siteName, year, month);
    setData(d);
    setLoading(false);
  }, [siteId, siteName, year, month]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const tabs = (data?.sheetsForExport ?? [])
    .filter((s) => (
      scope === "all" ? s.export_target !== "none"
      : scope === "operations" ? s.export_target !== "daily_report"
      : s.export_target === "daily_report"
    ))
    .sort(dailyReportSheetSorter)
    .map((s) => ({
      code: s.code,
      label: s.nameAr,
      kind: s.section_kind,
      hasNotesCol: (s.config?.notesColumns?.length ?? 0) > 0 || !!s.config?.hasNotesCol,
      count: s.section_kind === "log" ? (data?.byCategory[s.code] ?? []).length : null,
    }));

  useEffect(() => {
    if (onlyCategory || tabs.length === 0) return;
    if (!tabs.some((t) => t.code === activeTab)) setActiveTab(tabs[0].code);
  }, [tabs, activeTab, onlyCategory]);

  const tab = onlyCategory
    ? { code: onlyCategory, label: "", kind: "log" as const, hasNotesCol: false }
    : tabs.find((t) => t.code === activeTab) ?? tabs[0];

  return (
    <div dir="rtl">
      {!onlyCategory && tabs.length > 0 && (
      <div className="flex gap-1 mb-3 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.code}
            onClick={() => setActiveTab(t.code)}
            className={`flex items-center gap-1.5 text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${activeTab === t.code ? "bg-gray-900 text-white" : "bg-gray-50 text-gray-500"}`}
          >
            {t.label}
            {t.count !== null && (
              <span
                className={`min-w-[16px] h-4 px-1 rounded-full text-[9.5px] font-bold flex items-center justify-center ${
                  activeTab === t.code ? "bg-white/20 text-white" : "bg-gray-200 text-gray-500"
                }`}
              >
                {t.count}
              </span>
            )}
          </button>
        ))}
      </div>
      )}

      <div className="overflow-auto rounded-2xl border border-gray-100 bg-white">
        {loading || !data || !tab ? (
          <p className="text-sm text-gray-400 text-center py-10">جارٍ التحميل...</p>
        ) : tab.kind === "log" ? (
          <LogTable
            entries={data.byCategory[tab.code] ?? []}
            code={tab.code}
            customFields={data.logFieldsByCategory[tab.code] ?? []}
            onPhotoClick={setLightbox}
          />
        ) : (
          <CounterTable
            fields={data.counterFieldLabels[tab.code] ?? counterFieldsFor(tab.code)}
            hasNotesCol={tab.hasNotesCol}
            visibleDays={data.visibleDays}
            year={data.year}
            month={data.month}
            byDay={data.counterByCategoryAndDay[tab.code] ?? []}
          />
        )}
      </div>

      {lightbox && (
        <div onClick={() => setLightbox(null)} className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-6">
          <img src={lightbox} alt="" className="max-w-full max-h-full rounded-xl" />
        </div>
      )}
    </div>
  );
}

export function LogTable({ entries, code, customFields, onPhotoClick }: { entries: MonthlyReportEntry[]; code: string; customFields: CategoryField[]; onPhotoClick: (url: string) => void }) {
  const labels = LOG_LABELS[code] ?? DEFAULT_LOG_LABELS;
  const hasEndTime = labels.hasEndTime;
  const colCount = 1 + 2 + 3 + 1 + customFields.length + 5 + (hasEndTime ? 1 : 0) + 3 + 1;

  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead>
        <tr>
          <th style={seqTh} rowSpan={2}>م</th>
          <th style={th(NAVY)} colSpan={2}>{labels.timing}</th>
          <th style={th(NAVY)} colSpan={3}>{labels.place}</th>
          <th style={th(NAVY)} rowSpan={2}>{labels.desc}</th>
          {customFields.map((f) => (
            <th key={f.id} style={th(f.color ?? NAVY)} rowSpan={2}>{f.label_ar}</th>
          ))}
          <th style={th(NAVY)} rowSpan={2}>المسئولية</th>
          <th style={th(NAVY)} rowSpan={2}>الإجراء المتخذ</th>
          <th style={th(NAVY)} rowSpan={2}>المبلغ</th>
          <th style={th(NAVY)} rowSpan={2}>مستلم البلاغ</th>
          <th style={th(NAVY)} rowSpan={2}>{labels.status}</th>
          {hasEndTime && (
            <th style={{ ...th(NAVY), whiteSpace: "normal", maxWidth: 70 }} rowSpan={2}>
              توقيت الإنتهاء<br />من العطل
            </th>
          )}
          <th style={th(NAVY)} rowSpan={2}>صورة 1</th>
          <th style={th(NAVY)} rowSpan={2}>صورة 2</th>
          <th style={th(NAVY)} rowSpan={2}>صورة 3</th>
          <th style={th(NAVY)} rowSpan={2}>ملاحظات</th>
        </tr>
        <tr>
          <th style={th(HOUR_RED)}>الساعة</th>
          <th style={th(DAY_YELLOW, NAVY)}>اليوم</th>
          <th style={th(ZONE_AMBER, NAVY)}>المنطقة</th>
          <th style={th(BUILDING_GREEN, NAVY)}>المبنى</th>
          <th style={th(UNIT_BLUE, NAVY)}>الوحدة</th>
        </tr>
      </thead>
      <tbody>
        {entries.length === 0 && (
          <tr>
            <td colSpan={colCount} style={{ ...td, color: "#9CA3AF", padding: "20px 8px" }}>لا توجد أحداث</td>
          </tr>
        )}
        {entries.map((e, i) => {
          const statusColor = entryStatusColor(e.entry_status);
          return (
            <tr key={i}>
              <td style={seqTd}>{i + 1}</td>
              <td style={td}>{e.entry_time ? new Date(e.entry_time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : ""}</td>
              <td style={td}>{e.entry_time ? new Date(e.entry_time).toLocaleDateString("ar-EG") : ""}</td>
              <td style={td}>{e.location_free ?? ""}</td>
              <td style={td}>{e.location_building ?? ""}</td>
              <td style={td}>{e.location_unit ?? ""}</td>
              <td style={{ ...td, textAlign: "right", minWidth: 160 }}>{e.description ?? ""}</td>
              {customFields.map((f) => {
                const raw = e.custom_fields?.[f.field_key];
                const val = raw === null || raw === undefined || raw === "" ? "" : typeof raw === "boolean" ? (raw ? "نعم" : "لا") : String(raw);
                return <td key={f.id} style={td}>{val}</td>;
              })}
              <td style={td}>{e.responsibilityName ?? ""}</td>
              <td style={td}>{e.action_taken ?? ""}</td>
              <td style={td}>{e.reporterName ?? ""}</td>
              <td style={td}>{e.receiverName ?? ""}</td>
              <td style={statusColor ? { ...td, background: statusColor.bg === "bg-emerald-50" ? "#D9F2E3" : "#FBDCDC", color: statusColor.bg === "bg-emerald-50" ? "#0E7C4A" : "#C00000", fontWeight: 700 } : td}>
                {e.entry_status ?? ""}
              </td>
              {hasEndTime && <td style={td}></td>}
              {[0, 1, 2].map((pi) => (
                <td key={pi} style={td}>
                  {e.photos[pi] ? (
                    <img src={e.photos[pi]} alt="" onClick={() => onPhotoClick(e.photos[pi])} className="w-10 h-10 rounded object-cover cursor-pointer mx-auto" />
                  ) : ""}
                </td>
              ))}
              <td style={td}></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function CounterTable({
  fields,
  hasNotesCol,
  visibleDays,
  year,
  month,
  byDay,
}: {
  fields: { key: string; label: string }[];
  hasNotesCol: boolean;
  visibleDays: number;
  year: number;
  month: number;
  byDay: (Record<string, number> | null)[];
}) {
  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead>
        <tr>
          <th style={seqTh}>م</th>
          <th style={th(NAVY)}>اليوم</th>
          {fields.map((f) => <th key={f.key} style={th(NAVY)}>{f.label}</th>)}
          {hasNotesCol && <th style={th(NAVY)}>تاريخ التصريح</th>}
          {hasNotesCol && <th style={th(NAVY)}>ملاحظات</th>}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: visibleDays }).map((_, d) => (
          <tr key={d}>
            <td style={seqTd}>{d + 1}</td>
            <td style={td}>{new Date(year, month - 1, d + 1).toLocaleDateString("ar-EG")}</td>
            {fields.map((f) => <td key={f.key} style={td}>{byDay[d]?.[f.key] ?? 0}</td>)}
            {hasNotesCol && <td style={td}></td>}
            {hasNotesCol && <td style={td}></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
