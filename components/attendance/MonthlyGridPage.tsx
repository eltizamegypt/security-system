"use client";

import MonthCardButton from "@/components/attendance/MonthCardButton";
import { monthKey,monthsAgo } from "@/lib/utils/monthReview";
import { useState,useEffect,useCallback,useRef } from "react";
import type { MutableRefObject } from "react";
import { createClient } from "@/lib/supabase/client";
import { getOperationalContext } from "@/lib/utils/operationalDay";
import { fetchMonthlyGridData,fetchMonthlyGridDataFullDay,type MonthlyGridData } from "@/lib/utils/fetchMonthlyGridData";
import { generateMonthlyAttendanceWorkbook,downloadWorkbook } from "@/lib/utils/monthlyAttendanceExcel";
import { Building2,Sun,MoonStar,SunMoon,ChevronLeft,ChevronRight,X } from "lucide-react";
import { PickerIcon,useDoneFlash } from "@/components/ui/PickerLoading";
import { ExcelIcon } from "@/components/icons/BrandIcons";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

type Site = { id: string; name_ar: string };

export default function MonthlyGridPage({ role, variant = "full", externalSites, externalSiteId, externalLoading, onExternalSiteChange, initialMonth }: {
  role: "sm" | "tm"; variant?: "full" | "compact";
  initialMonth?: { year: number; month: number };
  externalSites?: { id: string; name: string }[];
  externalSiteId?: string;
  externalLoading?: boolean;
  onExternalSiteChange?: (id: string) => void;
}) {
  const supabase = createClient();
  const { has: hasCap } = useCapabilities();

  const [sites,        setSites]        = useState<Site[]>([]);
  const [siteId,        setSiteId]      = useState("");
  const canExport = hasCap("attendance.export_excel", siteId || undefined);
  const [shift,          setShift]      = useState<"day" | "night" | "full">(variant === "compact" ? "full" : getOperationalContext().shift);
  const [year,          setYear]        = useState(() => initialMonth?.year ?? new Date().getFullYear());
  const [month,         setMonth]       = useState(() => initialMonth?.month ?? new Date().getMonth() + 1);
  const [grid,          setGrid]        = useState<MonthlyGridData | null>(null);
  const [loadingSites,  setLoadingSites]= useState(true);
  const [loadingGrid,   setLoadingGrid] = useState(false);
  const gridDone = useDoneFlash(loadingGrid);
  const [exporting,     setExporting]   = useState(false);
  const [error,         setError]       = useState("");
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [sitePickerOpen,  setSitePickerOpen]  = useState(false);
  const todayThRef = useRef<HTMLTableCellElement | null>(null);

  useEffect(() => {
    if (externalSites) {
      setSites(externalSites.map((s) => ({ id: s.id, name_ar: s.name })));
      setLoadingSites(externalLoading ?? false);
      return;
    }
    (async () => {
      setLoadingSites(true);
      if (role === "tm") {
        const { data } = await supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar");
        setSites((data ?? []) as Site[]);
        if (data && data.length > 0) setSiteId(data[0].id);
      } else {
        const { data: { user: au } } = await supabase.auth.getUser();
        const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", au?.id ?? "").maybeSingle();
        if (!me) { setSites([]); setLoadingSites(false); return; }
        const { data: assigns } = await supabase.from("user_site_assignments")
          .select("site_id, sites(id, name_ar)").eq("user_id", me.id).eq("status", "active");
        type AR = { site_id: string; sites: { id: string; name_ar: string } | null };
        const list = ((assigns ?? []) as unknown as AR[]).filter((a) => a.sites).map((a) => a.sites!) as Site[];
        setSites(list);
        if (list.length > 0) setSiteId(list[0].id);
      }
      setLoadingSites(false);
    })();
  }, [externalSites, externalLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (externalSiteId !== undefined && externalSiteId !== "") setSiteId(externalSiteId);
  }, [externalSiteId]);

  const loadGrid = useCallback(async () => {
    if (!siteId) return;
    setLoadingGrid(true);
    setError("");
    try {
      const data = shift === "full"
        ? await fetchMonthlyGridDataFullDay(siteId, year, month)
        : await fetchMonthlyGridData(siteId, year, month, shift);
      setGrid(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ في تحميل البيانات");
    }
    setLoadingGrid(false);
  }, [siteId, year, month, shift]);

  useEffect(() => { loadGrid(); }, [loadGrid]);

  const skipScrollRef = useRef(false);
  useLiveRefresh({
    name: "monthly-grid",
    tables: siteId ? [{ table: "attendance", filter: `site_id=eq.${siteId}` }] : [],
    enabled: !!siteId,
    onRefresh: async () => {
      try {
        const data = shift === "full"
          ? await fetchMonthlyGridDataFullDay(siteId, year, month)
          : await fetchMonthlyGridData(siteId, year, month, shift);
        skipScrollRef.current = true;
        setGrid(data);
      } catch {  }
    },
  });

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
  }
  function nextMonth() {
    const now = new Date();
    if (year === now.getFullYear() && month === now.getMonth() + 1) return;
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
  }

  const monthLabelAr = new Date(year, month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  useEffect(() => {
    if (!grid) return;
    if (skipScrollRef.current) { skipScrollRef.current = false; return; }
    const t = setTimeout(() => {
      todayThRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
    }, 80);
    return () => clearTimeout(t);
  }, [grid]);

  async function handleExport() {
    if (!grid) return;
    setExporting(true);
    try {
      const wb = await generateMonthlyAttendanceWorkbook(grid);
      await downloadWorkbook(wb, `${grid.siteName} - Attendance - ${grid.monthLabel} ${grid.year}.xlsx`);
    } finally {
      setExporting(false);
    }
  }

  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month;
  const todayDate = today.getDate();

  if (loadingSites) {
    return <div className="p-6"><div className="h-40 bg-gray-100 rounded-2xl animate-pulse" /></div>;
  }

  if (sites.length === 0) {
    return (
      <div dir="rtl" className="text-center py-24 text-gray-400">
        <p className="text-4xl mb-3">📍</p>
        <p className="text-sm font-medium">مفيش مواقع متاحة</p>
      </div>
    );
  }

  const isCompact = variant === "compact";
  const roleColW = isCompact ? 110 : 150;
  const manColW  = isCompact ? 34  : 44;
  const currentSite = sites.find((s) => s.id === siteId);

  const cardMonth = role === "sm" && !!siteId && monthKey({ year, month }) < monthKey(monthsAgo(0));

  if (isCompact) {
    return (
      <div dir="rtl" className="px-4">

        <div className="flex items-center justify-between gap-2 mb-3 px-2.5 py-2 rounded-2xl bg-gradient-to-l from-brand-sky/45 to-brand-lime/45 backdrop-blur-md border border-white/60 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => sites.length > 1 && setSitePickerOpen(true)}
              className="flex items-center gap-1 min-w-0 shrink"
            >
              <Building2 size={20} className="text-brand-900 shrink-0" />
              <span className="text-[13px] font-bold text-brand-900 truncate">{currentSite?.name_ar ?? "—"}</span>
            </button>
            <button onClick={() => setMonthPickerOpen(true)}
              className="flex items-center gap-1 shrink-0">
              <PickerIcon loading={loadingGrid} done={gridDone} size={20} className="text-brand-900 shrink-0" />
              <span className="text-[13px] font-bold text-brand-900 whitespace-nowrap">{monthLabelAr}</span>
            </button>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button onClick={() => setShift("day")} aria-label="الوردية النهارية">
              <Sun size={21} className={shift==="day" ? "text-brand-lime-dark" : "text-brand-900/40"} />
            </button>
            <button onClick={() => setShift("night")} aria-label="الوردية الليلية">
              <MoonStar size={21} className={shift==="night" ? "text-brand-lime-dark" : "text-brand-900/40"} />
            </button>
            <button onClick={() => setShift("full")} aria-label="اليوم كامل">
              <SunMoon size={21} className={shift==="full" ? "text-brand-lime-dark" : "text-brand-900/40"} />
            </button>
            {cardMonth && <MonthCardButton siteId={siteId} month={{ year, month }} iconOnly iconSize={21} className="text-brand-900 disabled:opacity-40" />}
            {canExport && (
              <button onClick={handleExport} disabled={!grid || exporting} aria-label="تصدير إكسل" className="disabled:opacity-40">
                <ExcelIcon size={21} />
              </button>
            )}
          </div>
        </div>

        <div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-2 text-xs text-red-600">⚠️ {error}</div>
          )}

          {loadingGrid ? (
            <div className="h-48 bg-white/50 rounded-xl animate-pulse" />
          ) : !grid || grid.roles.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-brand-900 text-[12px] font-bold mb-1">
                {currentSite?.name_ar ?? "الموقع"} ليس له هيكل تنظيمي بعد
              </p>
              <p className="text-gray-400 text-[10px] leading-relaxed">تواصل مع المطوّر لإضافة الهيكل</p>
            </div>
          ) : (
            <div dir="ltr" className="rounded-xl overflow-x-auto overflow-y-hidden bg-white">
              <CompactGridTable grid={grid} roleColW={roleColW} manColW={manColW} isCurrentMonth={isCurrentMonth} todayDate={todayDate} todayThRef={todayThRef} />
            </div>
          )}
        </div>

        {monthPickerOpen && (
          <MonthPickerSheet
            year={year} month={month}
            onPick={(y, m) => { setYear(y); setMonth(m); setMonthPickerOpen(false); }}
            onClose={() => setMonthPickerOpen(false)}
          />
        )}
        {sitePickerOpen && sites.length > 1 && (
          <SitePickerSheet
            sites={sites} siteId={siteId}
            onPick={(id) => { setSiteId(id); onExternalSiteChange?.(id); setSitePickerOpen(false); }}
            onClose={() => setSitePickerOpen(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div dir="rtl" className="px-4 pt-6 pb-10">

      <div className="mb-4 space-y-2">
        <div className="flex gap-2">
          <select
            value={siteId}
            onChange={(e) => setSiteId(e.target.value)}
            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300 font-bold text-brand-900"
          >
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
          </select>
          <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-1.5 shrink-0">
            <button onClick={prevMonth} className="w-7 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 rounded-lg text-base">›</button>
            <span className="text-xs font-bold text-brand-900 min-w-[86px] text-center">{monthLabelAr}</span>
            <button onClick={nextMonth} disabled={isCurrentMonth}
              className="w-7 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-100 rounded-lg text-base disabled:opacity-30">‹</button>
          </div>
        </div>

        <div className="flex gap-2 items-center">
          <div className="flex-1 flex gap-1 bg-gray-100 rounded-xl p-1">
            <button onClick={() => setShift("day")}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${shift==="day" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500"}`}>
              الوردية النهارية
            </button>
            <button onClick={() => setShift("night")}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${shift==="night" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500"}`}>
              الوردية الليلية
            </button>
            <button onClick={() => setShift("full")}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${shift==="full" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500"}`}>
              اليوم كامل
            </button>
          </div>
          {cardMonth && <MonthCardButton siteId={siteId} month={{ year, month }} className="h-[38px] px-3 rounded-xl bg-brand-900 text-white text-xs font-bold shrink-0 inline-flex items-center gap-1.5 disabled:opacity-40" />}
          {canExport && (
            <button onClick={handleExport} disabled={!grid || exporting}
              title="تصدير Excel"
              className="h-[38px] px-3 bg-brand-lime-soft border border-brand-lime/40 text-brand-lime-dark rounded-xl hover:bg-brand-lime/20 disabled:opacity-40 text-xs font-bold shrink-0 transition-colors">
              {exporting ? "..." : "Excel ⬇"}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3 text-xs text-red-600">⚠️ {error}</div>
      )}

      {loadingGrid ? (
        <div className="h-64 bg-white rounded-2xl border border-gray-100 animate-pulse" />
      ) : !grid || grid.roles.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-100 text-center py-14 px-5">
          <div className="flex justify-center gap-1.5 mb-3" aria-hidden="true">
            <span className="w-3 h-3 border-[1.5px] border-brand-200 rotate-45 rounded-[3px]" />
            <span className="w-3 h-3 bg-brand-lime/50 rotate-45 rounded-[3px]" />
          </div>
          <p className="text-brand-900 text-[13px] font-bold mb-1">
            {sites.find((s) => s.id === siteId)?.name_ar ?? "الموقع"} ليس له هيكل تنظيمي بعد
          </p>
          <p className="text-gray-400 text-[11px] leading-relaxed mb-4">
            التمام بيتسجّل على أساس هيكل الموقع — تواصل مع المطوّر لإضافة الهيكل
          </p>
        </div>
      ) : (
        <div dir="ltr" className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
          <table className="border-collapse text-xs min-w-max">
            <thead>
              <tr>
                <th className="sticky right-0 bg-[#0E1A2C] text-white px-3 py-2 font-medium min-w-[150px] z-10">Role</th>
                <th className="bg-[#0E1A2C] text-white px-2 py-2 font-medium min-w-[44px]">Man.</th>
                {grid.dates.map((d, i) => (
                  <th key={d}
                    ref={isCurrentMonth && i + 1 === todayDate ? todayThRef : undefined}
                    className={`px-1.5 py-2 font-medium min-w-[30px] ${
                    isCurrentMonth && i + 1 === todayDate ? "bg-blue-500 text-white" : "bg-[#C4DA00] text-[#11192B]"
                  }`}>
                    {i + 1}
                  </th>
                ))}
                <th className="bg-[#0E1A2C] text-white px-2 py-2 font-medium min-w-[46px]">Total</th>
                <th className="bg-[#0E1A2C] text-white px-2 py-2 font-medium min-w-[52px]">Full</th>
                <th className="bg-[#0E1A2C] text-white px-2 py-2 font-medium min-w-[46px]">Short</th>
              </tr>
            </thead>
            <tbody>
              {grid.roles.map((role) => {
              const totalPresent = role.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((s: number, v) => s + (v ?? 0), 0);
              const fullManpower = role.contractual * grid.daysInMonth;
              const shortage = Math.max(0, fullManpower - totalPresent);
                return (
                  <tr key={role.name} className="border-t border-gray-100">
                    <td className="sticky right-0 bg-white px-3 py-2 font-medium text-gray-800">{role.name}</td>
                    <td className="text-center px-2 py-2 text-gray-500">{role.contractual}</td>
                    {role.dailyPresent.map((v, i) => (
                      <td key={i} className={`text-center px-1.5 py-2 ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>
                        {v === null ? <span className="text-gray-300">—</span> : v}
                      </td>
                    ))}
                    <td className="text-center px-2 py-2 font-semibold text-gray-800">{totalPresent}</td>
                    <td className="text-center px-2 py-2 text-gray-500">{fullManpower}</td>
                    <td className={`text-center px-2 py-2 font-semibold ${shortage > 0 ? "text-red-500" : "text-emerald-600"}`}>{shortage}</td>
                  </tr>
                );
              })}

              <tr className="border-t-2 border-gray-200 bg-gray-50 font-semibold">
                <td className="sticky right-0 bg-gray-50 px-3 py-2 text-gray-800">Total</td>
                <td className="text-center px-2 py-2 text-gray-600">{grid.roles.reduce((s, r) => s + r.contractual, 0)}</td>
                {Array.from({ length: grid.daysInMonth }, (_, i) => {
                  if (i >= grid.lastUpdatedDay) return <td key={i} className="text-center px-1.5 py-2 text-gray-300">—</td>;
                  const dayTotal = grid.roles.reduce((s, r) => s + (r.dailyPresent[i] ?? 0), 0);
                  return <td key={i} className={`text-center px-1.5 py-2 ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>{dayTotal}</td>;
                })}
                <td className="text-center px-2 py-2">{grid.roles.reduce((s, r) => s + r.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((a: number, b) => a + (b ?? 0), 0), 0)}</td>
                <td className="text-center px-2 py-2">{grid.roles.reduce((s, r) => s + r.contractual * grid.daysInMonth, 0)}</td>
                <td className="text-center px-2 py-2 text-red-500">
                  {Math.max(0, grid.roles.reduce((s, r) => s + r.contractual * grid.daysInMonth, 0) - grid.roles.reduce((s, r) => s + r.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((a: number, b) => a + (b ?? 0), 0), 0))}
                </td>
              </tr>

              {grid.equipment.length > 0 && (
                <>
                  <tr>
                    <td colSpan={grid.daysInMonth + 5} className="px-3 pt-4 pb-1 text-[11px] font-bold text-gray-500">🔧 Equipment</td>
                  </tr>
                  {grid.equipment.map((eq) => {
                    const totalAvail = eq.dailyAvailable.slice(0, grid.lastUpdatedDay).reduce((s: number, v) => s + (v ?? 0), 0);
                    const fullQty = eq.contractual * grid.daysInMonth;
                    return (
                      <tr key={eq.name} className="border-t border-gray-100">
                        <td className="sticky right-0 bg-white px-3 py-2 font-medium text-gray-800">{eq.name}</td>
                        <td className="text-center px-2 py-2 text-gray-500">{eq.contractual}</td>
                        {eq.dailyAvailable.map((v, i) => (
                          <td key={i} className={`text-center px-1.5 py-2 ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>
                            {v === null ? <span className="text-gray-300">—</span> : v}
                          </td>
                        ))}
                        <td className="text-center px-2 py-2 font-semibold text-gray-800">{totalAvail}</td>
                        <td className="text-center px-2 py-2 text-gray-500">{fullQty}</td>
                        <td className="text-center px-2 py-2 font-semibold text-emerald-600">{Math.max(0, fullQty - totalAvail)}</td>
                      </tr>
                    );
                  })}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[10px] text-gray-400 text-center mt-3">
        العمود الأزرق = اليوم الحالي
      </p>
    </div>
  );
}

function CompactGridTable({ grid, roleColW, manColW, isCurrentMonth, todayDate, todayThRef }: {
  grid: MonthlyGridData; roleColW: number; manColW: number; isCurrentMonth: boolean; todayDate: number;
  todayThRef: MutableRefObject<HTMLTableCellElement | null>;
}) {
  const rowBorder = "border-t border-gray-100";
  return (
    <table className="border-separate text-[11px]" style={{ borderSpacing: 0 }}>
      <thead>
        <tr>
          <th className="sticky right-0 z-20 bg-[#0E1A2C] text-white px-2.5 py-1.5 font-medium whitespace-nowrap" style={{ width: roleColW }}>Role</th>
          <th className="sticky z-20 bg-[#0E1A2C] text-white px-1.5 py-1.5 font-medium border-l border-white/10" style={{ width: manColW, right: roleColW }}>Man.</th>
          {grid.dates.map((d, i) => (
            <th key={d}
              ref={isCurrentMonth && i + 1 === todayDate ? todayThRef : undefined}
              className={`px-1.5 py-1.5 font-medium min-w-[28px] ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-500 text-white" : "bg-[#C4DA00] text-[#11192B]"}`}>
              {i + 1}
            </th>
          ))}
          <th className="bg-[#0E1A2C] text-white px-1.5 py-1.5 font-medium min-w-[40px]">Total</th>
          <th className="bg-[#0E1A2C] text-white px-1.5 py-1.5 font-medium min-w-[44px]">Full</th>
          <th className="bg-[#0E1A2C] text-white px-1.5 py-1.5 font-medium min-w-[40px]">Short</th>
        </tr>
      </thead>
      <tbody>
        {grid.roles.map((role) => {
          const totalPresent = role.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((s: number, v) => s + (v ?? 0), 0);
          const fullManpower = role.contractual * grid.daysInMonth;
          const shortage = Math.max(0, fullManpower - totalPresent);
          return (
            <tr key={role.name}>
              <td className={`sticky right-0 z-10 bg-white px-2.5 py-1.5 font-medium text-gray-800 whitespace-nowrap ${rowBorder}`} style={{ width: roleColW }}>{role.name}</td>
              <td className={`sticky z-10 bg-white text-center px-1 py-1.5 text-gray-500 border-l border-gray-100 ${rowBorder}`} style={{ width: manColW, right: roleColW }}>{role.contractual}</td>
              {role.dailyPresent.map((v, i) => (
                <td key={i} className={`text-center px-1 py-1.5 ${rowBorder} ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>
                  {v === null ? <span className="text-gray-300">—</span> : v}
                </td>
              ))}
              <td className={`text-center px-1 py-1.5 font-semibold text-gray-800 ${rowBorder}`}>{totalPresent}</td>
              <td className={`text-center px-1 py-1.5 text-gray-500 ${rowBorder}`}>{fullManpower}</td>
              <td className={`text-center px-1 py-1.5 font-semibold ${rowBorder} ${shortage > 0 ? "text-red-500" : "text-emerald-600"}`}>{shortage}</td>
            </tr>
          );
        })}

        <tr className="font-semibold">
          <td className="sticky right-0 z-10 bg-gray-50 px-2.5 py-1.5 text-gray-800 border-t-2 border-gray-200" style={{ width: roleColW }}>Total</td>
          <td className="sticky z-10 bg-gray-50 text-center px-1 py-1.5 text-gray-700 border-l border-gray-200 border-t-2" style={{ width: manColW, right: roleColW }}>
            {grid.roles.reduce((s, r) => s + r.contractual, 0)}
          </td>
          {Array.from({ length: grid.daysInMonth }, (_, i) => {
            if (i >= grid.lastUpdatedDay) return <td key={i} className="text-center px-1 py-1.5 text-gray-300 bg-gray-50 border-t-2 border-gray-200">—</td>;
            const dayTotal = grid.roles.reduce((s, r) => s + (r.dailyPresent[i] ?? 0), 0);
            return <td key={i} className={`text-center px-1 py-1.5 bg-gray-50 border-t-2 border-gray-200 ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>{dayTotal}</td>;
          })}
          <td className="text-center px-1 py-1.5 bg-gray-50 border-t-2 border-gray-200">{grid.roles.reduce((s, r) => s + r.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((a: number, b) => a + (b ?? 0), 0), 0)}</td>
          <td className="text-center px-1 py-1.5 bg-gray-50 border-t-2 border-gray-200">{grid.roles.reduce((s, r) => s + r.contractual * grid.daysInMonth, 0)}</td>
          <td className="text-center px-1 py-1.5 text-red-500 bg-gray-50 border-t-2 border-gray-200">
            {Math.max(0, grid.roles.reduce((s, r) => s + r.contractual * grid.daysInMonth, 0) - grid.roles.reduce((s, r) => s + r.dailyPresent.slice(0, grid.lastUpdatedDay).reduce((a: number, b) => a + (b ?? 0), 0), 0))}
          </td>
        </tr>

        {grid.equipment.length > 0 && (
          <>
            <tr><td colSpan={grid.daysInMonth + 5} className="px-2.5 pt-3 pb-1 text-[10px] font-bold text-gray-500">🔧 Equipment</td></tr>
            {grid.equipment.map((eq) => {
              const totalAvail = eq.dailyAvailable.slice(0, grid.lastUpdatedDay).reduce((s: number, v) => s + (v ?? 0), 0);
              const fullQty = eq.contractual * grid.daysInMonth;
              return (
                <tr key={eq.name}>
                  <td className={`sticky right-0 z-10 bg-white px-2.5 py-1.5 font-medium text-gray-800 whitespace-nowrap ${rowBorder}`} style={{ width: roleColW }}>{eq.name}</td>
                  <td className={`sticky z-10 bg-white text-center px-1 py-1.5 text-gray-500 border-l border-gray-100 ${rowBorder}`} style={{ width: manColW, right: roleColW }}>{eq.contractual}</td>
                  {eq.dailyAvailable.map((v, i) => (
                    <td key={i} className={`text-center px-1 py-1.5 ${rowBorder} ${isCurrentMonth && i + 1 === todayDate ? "bg-blue-50" : ""}`}>
                      {v === null ? <span className="text-gray-300">—</span> : v}
                    </td>
                  ))}
                  <td className={`text-center px-1 py-1.5 font-semibold text-gray-800 ${rowBorder}`}>{totalAvail}</td>
                  <td className={`text-center px-1 py-1.5 text-gray-500 ${rowBorder}`}>{fullQty}</td>
                  <td className={`text-center px-1 py-1.5 font-semibold text-emerald-600 ${rowBorder}`}>{Math.max(0, fullQty - totalAvail)}</td>
                </tr>
              );
            })}
          </>
        )}
      </tbody>
    </table>
  );
}

const MONTH_NAMES_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];

function MonthPickerSheet({ year, month, onPick, onClose }: {
  year: number; month: number; onPick: (y: number, m: number) => void; onClose: () => void;
}) {
  const [pickYear, setPickYear] = useState(year);
  const now = new Date();
  const isFuture = (y: number, m: number) => y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <button onClick={() => setPickYear((y) => y - 1)} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 rounded-lg">
            <ChevronRight size={18} />
          </button>
          <h3 className="font-bold text-brand-900" dir="ltr">{pickYear}</h3>
          <button onClick={() => setPickYear((y) => y + 1)} disabled={pickYear >= now.getFullYear()}
            className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 rounded-lg disabled:opacity-30">
            <ChevronLeft size={18} />
          </button>
          <button onClick={onClose} className="absolute left-4 text-gray-400"><X size={18} /></button>
        </div>
        <div className="grid grid-cols-3 gap-2 p-4">
          {MONTH_NAMES_AR.map((name, i) => {
            const m = i + 1;
            const disabled = isFuture(pickYear, m);
            const active = pickYear === year && m === month;
            return (
              <button key={m} disabled={disabled} onClick={() => onPick(pickYear, m)}
                className={`py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                  active ? "bg-[#0E1A2C] text-brand-lime" : disabled ? "text-gray-300" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}>
                {name}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SitePickerSheet({ sites, siteId, onPick, onClose }: {
  sites: Site[]; siteId: string; onPick: (id: string) => void; onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-bold text-brand-900">اختر الموقع</h3>
          <button onClick={onClose} className="text-gray-400"><X size={18} /></button>
        </div>
        <div className="p-3 space-y-1">
          {sites.map((s) => (
            <button key={s.id} onClick={() => onPick(s.id)}
              className={`w-full text-right px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${
                s.id === siteId ? "bg-[#0E1A2C] text-brand-lime" : "text-gray-700 hover:bg-gray-50"
              }`}>
              {s.name_ar}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
