"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { exportCombinedDailyMonthly } from "@/lib/utils/dailyReportExcel";
import { ExcelIcon } from "@/components/icons/BrandIcons";
import MonthlyReportTabs from "@/components/daily-events/MonthlyReportTabs";
import { CalendarDays,ChevronRight,ChevronLeft,X } from "lucide-react";
import { useCapabilities } from "@/lib/utils/useCapabilities";

type Site = { id: string; name: string };

const MONTH_NAMES_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

export default function DailyReportContent({ onClose }: { onClose?: () => void }) {
  const supabase = createClient();
  const { has: hasCap } = useCapabilities();

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);
  const canExport = hasCap("daily_report.export", selectedSite?.id);

  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const [exporting, setExporting] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(monthCursor.year);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }

    const { data: assignRows } = await supabase
      .from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  async function exportMonth() {
    if (!selectedSite) return;
    setExporting(true);
    try {
      await exportCombinedDailyMonthly(supabase, selectedSite.id, selectedSite.name, monthCursor.year, monthCursor.month);
    } finally {
      setExporting(false);
    }
  }

  const now = new Date();
  const isFutureMonth = (y: number, m: number) => y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);
  const monthLabel = new Date(monthCursor.year, monthCursor.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p></div>;

  return (
    <div dir="rtl" className="px-4 pt-5 pb-24">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-bold text-gray-900">التقرير اليومي</h1>
        <div className="flex items-center gap-1">
          {onClose && (
            <button onClick={onClose} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all">
              <X size={14} className="text-white" strokeWidth={2.5} />
            </button>
          )}
        </div>
      </div>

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

      <div className="flex items-center justify-between gap-2 mb-4 px-2.5 py-2 rounded-2xl bg-gradient-to-l from-brand-sky/45 to-brand-lime/45 backdrop-blur-md border border-white/60 shadow-sm">
        <div className="relative">
          <button
            onClick={() => { setPickerYear(monthCursor.year); setShowMonthPicker((v) => !v); }}
            className="flex items-center gap-1.5"
          >
            <CalendarDays size={20} className="text-brand-900 shrink-0" />
            <span className="text-[13px] font-bold text-brand-900 whitespace-nowrap">{monthLabel}</span>
          </button>

          {showMonthPicker && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowMonthPicker(false)} />
              <div className="absolute right-0 top-[34px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-3 w-64">
                <div className="flex items-center justify-between mb-2 px-1">
                  <button onClick={() => setPickerYear((y) => y - 1)} className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700"><ChevronRight size={16} /></button>
                  <span className="text-[12px] font-bold text-brand-900" dir="ltr">{pickerYear}</span>
                  <button onClick={() => setPickerYear((y) => y + 1)} disabled={pickerYear >= now.getFullYear()} className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-gray-700 disabled:opacity-20"><ChevronLeft size={16} /></button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES_AR.map((name, i) => {
                    const m = i + 1;
                    const disabled = isFutureMonth(pickerYear, m);
                    const active = pickerYear === monthCursor.year && m === monthCursor.month;
                    return (
                      <button
                        key={m}
                        disabled={disabled}
                        onClick={() => { setMonthCursor({ year: pickerYear, month: m }); setShowMonthPicker(false); }}
                        className={`py-2 rounded-lg text-[11px] font-semibold transition-colors ${
                          active ? "bg-brand-900 text-white" : disabled ? "text-gray-300" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-3">
          {canExport && (
            <button onClick={exportMonth} disabled={!selectedSite || exporting} aria-label="تصدير إكسل" className="flex flex-col items-center gap-0.5 disabled:opacity-40">
              <ExcelIcon size={19} />
              <span className="text-[9px] font-medium text-brand-900" dir="ltr">Export Excel</span>
            </button>
          )}
        </div>
      </div>

      {selectedSite && (
        <MonthlyReportTabs
          siteId={selectedSite.id}
          siteName={selectedSite.name}
          year={monthCursor.year}
          month={monthCursor.month}
          scope="all"
        />
      )}

    </div>
  );
}
