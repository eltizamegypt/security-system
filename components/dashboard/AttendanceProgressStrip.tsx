"use client";

import { useMemo,useRef,useState } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { getOperationalContext } from "@/lib/utils/operationalDay";
import { useSiteManagerDashboard } from "@/components/dashboard/SiteManagerDashboardProvider";
import { fetchSiteAttendanceCard } from "@/lib/utils/fetchSiteAttendanceCard";
import { ClipboardCheck,Building2,Check,X } from "lucide-react";
import type { ExportData } from "@/lib/utils/attendanceExport";

const AttendanceCardVisual = dynamic(() => import("@/components/attendance/AttendanceCardVisual"), { ssr: false });

type DayCellStatus = "done" | "pending" | "future";

function colorOf(status: DayCellStatus): string {
  if (status === "done") return "#10b981";
  if (status === "pending") return "#fbbf24";
  return "#f3f4f6";
}

type ShiftPreview = { card: ExportData | null; attId: string | null; attStatus: string | null };
type Preview = { date: string; day: ShiftPreview; night: ShiftPreview };

export default function AttendanceProgressStrip() {
  const { loading, monthDataLoading, sites, selectedSite, cycleSite, attendanceMonthRows, reloadMonth } =
    useSiteManagerDashboard();

  const [preview, setPreview] = useState<Preview | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [approving, setApproving] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const statusMap = useMemo(() => {
    const map: Record<string, { day?: string; night?: string }> = {};
    attendanceMonthRows.forEach((r) => {
      if (!map[r.operational_date]) map[r.operational_date] = {};
      const key = r.shiftCode === "SHF-NIGHT" ? "night" : "day";
      if (map[r.operational_date][key] !== "approved") map[r.operational_date][key] = r.status;
    });
    return map;
  }, [attendanceMonthRows]);

  if (loading || monthDataLoading || sites.length === 0 || !selectedSite) return null;

  const today = new Date();
  const ctx = getOperationalContext();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthLabel = today.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    const dayDue = dateStr <= ctx.date;
    const nightDue = dateStr < ctx.date || (dateStr === ctx.date && ctx.shift === "night");

    const dayStatus: DayCellStatus = !dayDue ? "future" : statusMap[dateStr]?.day === "approved" ? "done" : "pending";
    const nightStatus: DayCellStatus = !nightDue ? "future" : statusMap[dateStr]?.night === "approved" ? "done" : "pending";

    return { dayNum, dateStr, dayStatus, nightStatus };
  });

  function openDay(dateStr: string) {
    if (!selectedSite) return;
    setActiveIdx(0);
    const empty: ShiftPreview = { card: null, attId: null, attStatus: null };
    setPreview({ date: dateStr, day: empty, night: empty });
    fetchSiteAttendanceCard(selectedSite.id, selectedSite.name, "day", dateStr).then((r) =>
      setPreview((p) => (p && p.date === dateStr ? { ...p, day: { card: r.card, attId: r.attId, attStatus: r.attStatus } } : p)));
    fetchSiteAttendanceCard(selectedSite.id, selectedSite.name, "night", dateStr).then((r) =>
      setPreview((p) => (p && p.date === dateStr ? { ...p, night: { card: r.card, attId: r.attId, attStatus: r.attStatus } } : p)));
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    setActiveIdx(Math.round(el.scrollLeft / el.clientWidth));
  }

  function goToSlide(i: number) {
    scrollRef.current?.scrollTo({ left: i * (scrollRef.current?.clientWidth ?? 0), behavior: "smooth" });
    setActiveIdx(i);
  }

  const activeShift = activeIdx === 0 ? preview?.day : preview?.night;

  async function approveFromPreview(approve: boolean) {
    if (!activeShift?.attId || approving) return;
    setApproving(true);
    const attId = activeShift.attId;
    const supabase = createClient();
    if (approve) {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      await supabase.from("attendance")
        .update({ status: "approved", approved_by: me?.id ?? null, updated_at: new Date().toISOString() })
        .eq("id", attId);
    } else {
      await supabase.from("attendance")
        .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
        .eq("id", attId);
    }
    setApproving(false);
    setPreview(null);
    reloadMonth();
  }

  return (
    <div dir="rtl" className="mb-4">
      <div className="flex items-center justify-between mb-1.5 px-1">
        <div className="flex items-center gap-1.5">
          <ClipboardCheck size={14} className="text-brand-900" />
          <span className="text-[12px] font-bold text-brand-900">متابعة التمام</span>
        </div>
        <div className="flex items-center gap-2" dir="ltr">
          {sites.length > 1 && (
            <button
              onClick={cycleSite}
              className="flex items-center gap-1 text-[10px] text-gray-500"
            >
              <Building2 size={11} /> {selectedSite.name}
            </button>
          )}
          <span className="text-[12px] font-bold text-brand-900">{monthLabel}</span>
        </div>
      </div>

      <div dir="ltr" className="bg-white rounded-2xl overflow-x-auto">
        <div className="flex gap-[3px] px-2 py-2 w-max">
          {days.map((d) => {
            const bothFuture = d.dayStatus === "future" && d.nightStatus === "future";
            return (
              <button
                key={d.dayNum}
                type="button"
                disabled={bothFuture}
                onClick={() => openDay(d.dateStr)}
                title={`${d.dayNum} ${monthLabel} — الوردية النهارية: ${d.dayStatus === "done" ? "معتمد" : d.dayStatus === "pending" ? "معلّق" : "—"} · الوردية الليلية: ${d.nightStatus === "done" ? "معتمد" : d.nightStatus === "pending" ? "معلّق" : "—"}`}
                aria-label={`${d.dayNum} ${monthLabel}`}
                className="w-5 h-5 rounded-full shrink-0 relative overflow-hidden flex items-center justify-center disabled:cursor-default active:scale-90 transition-transform"
                style={{ background: "#f3f4f6" }}
              >
                <span className="absolute inset-y-0 left-0 w-1/2" style={{ background: colorOf(d.dayStatus) }} />
                <span className="absolute inset-y-0 right-0 w-1/2" style={{ background: colorOf(d.nightStatus) }} />
                <span className="relative text-[7px] font-bold text-white pointer-events-none" style={{ textShadow: "0 0 2px rgba(0,0,0,0.5)" }}>{d.dayNum}</span>
              </button>
            );
          })}
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-5" onClick={() => setPreview(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-[340px]" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-start mb-2">
              <button
                onClick={() => setPreview(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg hover:bg-red-700 transition-colors"
              >
                <X size={16} strokeWidth={3} />
              </button>
            </div>

            <div
              dir="ltr"
              key={preview.date}
              ref={scrollRef}
              onScroll={handleScroll}
              className="flex overflow-x-auto snap-x snap-mandatory rounded-2xl"
              style={{ scrollbarWidth: "none" }}
            >
              {[preview.day, preview.night].map((sp, i) => (
                <div key={i} className="w-full shrink-0 snap-center">
                  {sp.card ? (
                    <AttendanceCardVisual data={sp.card} />
                  ) : (
                    <div className="bg-brand-900 rounded-2xl h-64 flex items-center justify-center animate-pulse">
                      <span className="text-white/40 text-[12px]">جاري التحميل…</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-1.5 mt-2">
              {[0, 1].map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goToSlide(i)}
                  aria-label={i === 0 ? "الوردية النهارية" : "الوردية الليلية"}
                  className={`h-1.5 rounded-full transition-all ${activeIdx === i ? "w-5 bg-white" : "w-1.5 bg-white/30"}`}
                />
              ))}
            </div>

            {activeShift?.attStatus === "submitted" && (
              <div className="mt-2 flex gap-2" dir="rtl">
                <button
                  onClick={() => approveFromPreview(true)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  <Check size={16} strokeWidth={3} /> اعتماد
                </button>
                <button
                  onClick={() => approveFromPreview(false)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  ☉ رجّع لشركة التشغيل
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
