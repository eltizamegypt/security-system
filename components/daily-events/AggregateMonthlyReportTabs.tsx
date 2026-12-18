"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchMonthlyReportData,MonthlyReportEntry } from "@/lib/utils/dailyReportExcel";
import { counterFieldsFor,entryStatusColor,CategoryField } from "@/lib/utils/dailyEvents";

const NAVY = "#0E1A2C";
const LIME = "#C4DA00";
const SITE_PURPLE = "#6B4FA8";
const UNIT_BLUE = "#0070C0";
const BUILDING_GREEN = "#00B050";
const ZONE_AMBER = "#FFC000";
const HOUR_RED = "#FF0000";
const DAY_YELLOW = "#FFFF00";

const TABS = [
  { code: "client_complaints", label: "مخالفات / شكاوى العملاء", kind: "log" as const },
  { code: "daily_damaged", label: "الأعطال اليومية", kind: "log" as const },
  { code: "lost_found", label: "معثورات ومفقودات", kind: "log" as const },
  { code: "car_counter", label: "عداد السيارات", kind: "counter" as const },
  { code: "units_under_finishing", label: "وحدات تحت التشطيب", kind: "counter" as const },
];

const LOG_LABELS: Record<string, { place: string; timing: string; desc: string; status: string }> = {
  daily_damaged: { place: "مكان العطل", timing: "توقيت إكتشاف العطل", desc: "وصف العطل", status: "موقف العطل" },
  client_complaints: { place: "مكان المخالفة / الشكوى", timing: "توقيت المخالفة / الشكوى", desc: "وصف المخالفة / الشكوى", status: "موقف الشكوى" },
  lost_found: { place: "مكان المخالفة", timing: "توقيت المخالفة", desc: "وصف المخالفة / الشكوى", status: "موقف الشكوى" },
};
const DEFAULT_LOG_LABELS = { place: "المكان", timing: "التوقيت", desc: "الوصف", status: "الموقف" };

const th = (bg: string, color = "#fff"): React.CSSProperties => ({
  background: bg, color, fontSize: 11, fontWeight: 700, padding: "6px 8px", border: "1px solid #d9d9d9", whiteSpace: "nowrap",
});
const seqTh: React.CSSProperties = { ...th(NAVY), position: "sticky", right: 0, zIndex: 2 };
const td: React.CSSProperties = { fontSize: 12, padding: "6px 8px", border: "1px solid #eee", textAlign: "center", whiteSpace: "nowrap" };
const seqTd: React.CSSProperties = { ...td, background: LIME, fontWeight: 700, position: "sticky", right: 0 };

type AggEntry = MonthlyReportEntry & { siteName: string };
type AggData = {
  byCategory: Record<string, AggEntry[]>;
  logFieldsByCategory: Record<string, CategoryField[]>;
  counterFieldLabels: Record<string, { key: string; label: string }[]>;
  counterByCategoryAndSite: Record<string, { siteName: string; total: number; byField: Record<string, number> }[]>;
  visibleDays: number;
};

async function fetchAggregateData(
  supabase: ReturnType<typeof createClient>,
  sites: { id: string; name: string }[],
  year: number,
  month: number
): Promise<AggData> {
  const perSite = await Promise.all(
    sites.map((s) => fetchMonthlyReportData(supabase, s.id, s.name, year, month))
  );

  const byCategory: Record<string, AggEntry[]> = {};
  const counterByCategoryAndSite: Record<string, { siteName: string; total: number; byField: Record<string, number> }[]> = {};
  let logFieldsByCategory: Record<string, CategoryField[]> = {};
  let counterFieldLabels: Record<string, { key: string; label: string }[]> = {};
  let visibleDays = 0;

  TABS.forEach((t) => {
    if (t.kind === "log") byCategory[t.code] = [];
    else counterByCategoryAndSite[t.code] = [];
  });

  perSite.forEach((d, idx) => {
    const siteName = sites[idx].name;
    visibleDays = Math.max(visibleDays, d.visibleDays);
    if (Object.keys(logFieldsByCategory).length === 0) logFieldsByCategory = d.logFieldsByCategory;
    if (Object.keys(counterFieldLabels).length === 0) counterFieldLabels = d.counterFieldLabels;

    TABS.forEach((t) => {
      if (t.kind === "log") {
        const entries = (d.byCategory[t.code] ?? []).map((e) => ({ ...e, siteName }));
        byCategory[t.code].push(...entries);
      } else {
        const fields = d.counterFieldLabels[t.code] ?? counterFieldsFor(t.code);
        const byField: Record<string, number> = {};
        let total = 0;
        (d.counterByCategoryAndDay[t.code] ?? []).forEach((day) => {
          if (!day) return;
          fields.forEach((f) => {
            const v = day[f.key] ?? 0;
            byField[f.key] = (byField[f.key] ?? 0) + v;
            total += v;
          });
        });
        counterByCategoryAndSite[t.code].push({ siteName, total, byField });
      }
    });
  });

  return { byCategory, logFieldsByCategory, counterFieldLabels, counterByCategoryAndSite, visibleDays };
}

export default function AggregateMonthlyReportTabs({
  sites, year, month,
}: { sites: { id: string; name: string }[]; year: number; month: number }) {
  const supabase = createClient();
  const [data, setData] = useState<AggData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(TABS[0].code);
  const [lightbox, setLightbox] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await fetchAggregateData(supabase, sites, year, month);
    setData(d);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sites.map((s) => s.id).join(","), year, month]);

  useEffect(() => { load(); }, [load]);

  const tab = TABS.find((t) => t.code === activeTab)!;

  return (
    <div dir="rtl">
      <div className="flex gap-1 mb-3 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button
            key={t.code}
            onClick={() => setActiveTab(t.code)}
            className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${activeTab === t.code ? "bg-gray-900 text-white" : "bg-gray-50 text-gray-500"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="overflow-auto rounded-2xl border border-gray-100 bg-white">
        {loading || !data ? (
          <p className="text-sm text-gray-400 text-center py-10">جارٍ تجميع بيانات كل المواقع...</p>
        ) : tab.kind === "log" ? (
          <AggLogTable
            entries={data.byCategory[tab.code] ?? []}
            code={tab.code}
            customFields={data.logFieldsByCategory[tab.code] ?? []}
            onPhotoClick={setLightbox}
          />
        ) : (
          <AggCounterTable
            fields={data.counterFieldLabels[tab.code] ?? counterFieldsFor(tab.code)}
            rows={data.counterByCategoryAndSite[tab.code] ?? []}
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

function AggLogTable({ entries, code, customFields, onPhotoClick }: { entries: AggEntry[]; code: string; customFields: CategoryField[]; onPhotoClick: (url: string) => void }) {
  const labels = LOG_LABELS[code] ?? DEFAULT_LOG_LABELS;
  if (entries.length === 0) return <p className="text-sm text-gray-400 text-center py-10">لا توجد أحداث عبر أي موقع الشهر ده</p>;

  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead>
        <tr>
          <th style={seqTh} rowSpan={2}>م</th>
          <th style={th(SITE_PURPLE)} rowSpan={2}>الموقع</th>
          <th style={th(NAVY)} colSpan={2}>{labels.timing}</th>
          <th style={th(NAVY)} colSpan={3}>{labels.place}</th>
          <th style={th(NAVY)} rowSpan={2}>{labels.desc}</th>
          {customFields.map((f) => <th key={f.id} style={th(f.color ?? NAVY)} rowSpan={2}>{f.label_ar}</th>)}
          <th style={th(NAVY)} rowSpan={2}>المسئولية</th>
          <th style={th(NAVY)} rowSpan={2}>{labels.status}</th>
          <th style={th(NAVY)} rowSpan={2}>صورة</th>
        </tr>
        <tr>
          <th style={th(HOUR_RED)}>الساعة</th>
          <th style={th(DAY_YELLOW, NAVY)}>اليوم</th>
          <th style={th(UNIT_BLUE, NAVY)}>الوحدة</th>
          <th style={th(BUILDING_GREEN, NAVY)}>المبنى</th>
          <th style={th(ZONE_AMBER, NAVY)}>المنطقة</th>
        </tr>
      </thead>

      <tbody>
        {entries.map((e, i) => {
          const statusColor = entryStatusColor(e.entry_status);
          return (
            <tr key={i}>
              <td style={seqTd}>{i + 1}</td>
              <td style={{ ...td, fontWeight: 700, color: SITE_PURPLE }}>{e.siteName}</td>
              <td style={td}>{e.entry_time ? new Date(e.entry_time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : ""}</td>
              <td style={td}>{e.entry_time ? new Date(e.entry_time).toLocaleDateString("ar-EG") : ""}</td>
              <td style={td}>{e.location_unit ?? ""}</td>
              <td style={td}>{e.location_building ?? ""}</td>
              <td style={td}>{e.location_free ?? ""}</td>
              <td style={{ ...td, textAlign: "right", minWidth: 160 }}>{e.description ?? ""}</td>
              {customFields.map((f) => {
                const raw = e.custom_fields?.[f.field_key];
                const val = raw === null || raw === undefined || raw === "" ? "" : typeof raw === "boolean" ? (raw ? "نعم" : "لا") : String(raw);
                return <td key={f.id} style={td}>{val}</td>;
              })}
              <td style={td}>{e.responsibilityName ?? ""}</td>
              <td style={statusColor ? { ...td, background: statusColor.bg === "bg-emerald-50" ? "#D9F2E3" : "#FBDCDC", color: statusColor.bg === "bg-emerald-50" ? "#0E7C4A" : "#C00000", fontWeight: 700 } : td}>
                {e.entry_status ?? ""}
              </td>
              <td style={td}>
                {e.photos[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.photos[0]} alt="" onClick={() => onPhotoClick(e.photos[0])} className="w-10 h-10 rounded object-cover cursor-pointer mx-auto" />
                ) : ""}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function AggCounterTable({ fields, rows }: { fields: { key: string; label: string }[]; rows: { siteName: string; total: number; byField: Record<string, number> }[] }) {
  if (rows.length === 0) return <p className="text-sm text-gray-400 text-center py-10">لا توجد بيانات</p>;
  const grandTotal = rows.reduce((s, r) => s + r.total, 0);

  return (
    <table style={{ borderCollapse: "collapse", width: "100%" }}>
      <thead>
        <tr>
          <th style={seqTh}>م</th>
          <th style={th(SITE_PURPLE)}>الموقع</th>
          {fields.map((f) => <th key={f.key} style={th(NAVY)}>{f.label}</th>)}
          <th style={th(LIME, NAVY)}>الإجمالي</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td style={seqTd}>{i + 1}</td>
            <td style={{ ...td, fontWeight: 700, color: SITE_PURPLE }}>{r.siteName}</td>
            {fields.map((f) => <td key={f.key} style={td}>{r.byField[f.key] ?? 0}</td>)}
            <td style={{ ...td, fontWeight: 700, background: "#F5F9E0" }}>{r.total}</td>
          </tr>
        ))}
        <tr>
          <td style={{ ...seqTd, background: NAVY, color: "#fff" }}>—</td>
          <td style={{ ...td, fontWeight: 700, background: NAVY, color: "#fff" }}>كل المواقع</td>
          {fields.map((f) => (
            <td key={f.key} style={{ ...td, fontWeight: 700, background: NAVY, color: "#fff" }}>
              {rows.reduce((s, r) => s + (r.byField[f.key] ?? 0), 0)}
            </td>
          ))}
          <td style={{ ...td, fontWeight: 700, background: NAVY, color: LIME }}>{grandTotal}</td>
        </tr>
      </tbody>
    </table>
  );
}
