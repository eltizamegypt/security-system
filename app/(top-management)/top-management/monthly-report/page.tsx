"use client";

import { Suspense,useCallback,useEffect,useMemo,useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays,ChevronRight,ChevronLeft,ChevronLeft as Go,Lock,MessageSquare,BadgeCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { STATUS_LABEL,fetchMonthReports,fmtDateTimeAr,type SiteReportRow } from "@/lib/utils/monthlyReportReview";
import MonthlyReviewDetail from "@/components/monthly-report/MonthlyReviewDetail";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

const MONTH_NAMES_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const ORDER: Record<string, number> = { review: 0, returned: 1, approved: 2, sent: 3, draft: 4, none: 5 };
const CHIP: Record<string, string> = {
  review: "bg-brand-sky-soft text-brand-sky-dark",
  returned: "bg-amber-100 text-amber-700",
  approved: "bg-brand-lime text-brand-900",
  sent: "bg-brand-lime/60 text-brand-900",
  draft: "bg-gray-100 text-gray-500",
  none: "bg-gray-100 text-gray-400",
};

type Filter = "all" | "review" | "returned" | "approved";

function Inner() {
  const supabase = useMemo(() => createClient(), []);
  const { has, ready } = useCapabilities();
  const params = useSearchParams();

  const [monthCursor, setMonthCursor] = useState(() => {
    const p = params.get("period");
    const m = p?.match(/^(\d{4})-(\d{2})$/);
    if (m) return { year: Number(m[1]), month: Number(m[2]) };
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  const [rows, setRows] = useState<SiteReportRow[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [openSiteId, setOpenSiteId] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerYear, setPickerYear] = useState(monthCursor.year);
  const [deepLinked, setDeepLinked] = useState(false);

  const canReview = has("monthly_report.review");

  const load = useCallback(async () => {
    setRows(await fetchMonthReports(supabase, monthCursor.year, monthCursor.month));
  }, [supabase, monthCursor]);

  useEffect(() => { if (canReview) load(); }, [canReview, load]);

  useEffect(() => {
    const id = params.get("report");
    if (!id || deepLinked || !rows) return;
    const hit = rows.find((r) => r.reportId === id);
    if (hit) { setOpenSiteId(hit.siteId); setDeepLinked(true); }
  }, [params, rows, deepLinked]);

  useLiveRefresh({
    name: "tm-monthly-report",
    tables: ["monthly_reports", "monthly_report_events"],
    enabled: canReview,
    onRefresh: () => load(),
  });

  if (!ready) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (!canReview) {
    return (
      <div dir="rtl" className="px-6 pt-16 text-center">
        <span className="mx-auto w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center"><Lock size={22} className="text-gray-400" /></span>
        <p className="mt-4 text-[14px] font-medium text-gray-700">هذه الشاشة للمراجع المعتمد للتقرير الشهري فقط.</p>
      </div>
    );
  }

  const now = new Date();
  const isFutureMonth = (y: number, m: number) => y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);
  const monthLabel = new Date(monthCursor.year, monthCursor.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  const counts = {
    review: rows?.filter((r) => r.status === "review").length ?? 0,
    returned: rows?.filter((r) => r.status === "returned").length ?? 0,
    approved: rows?.filter((r) => r.status === "approved" || r.status === "sent").length ?? 0,
  };
  const visible = (rows ?? [])
    .filter((r) => filter === "all" || (filter === "approved" ? r.status === "approved" || r.status === "sent" : r.status === filter))
    .sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9) || a.siteName.localeCompare(b.siteName));
  const openRow = rows?.find((r) => r.siteId === openSiteId && r.reportId) ?? null;

  const tabs: { key: Filter; label: string; n?: number }[] = [
    { key: "all", label: "الكل" },
    { key: "review", label: "بانتظار المراجعة", n: counts.review },
    { key: "returned", label: "أُعيد للتعديل", n: counts.returned },
    { key: "approved", label: "معتمد", n: counts.approved },
  ];

  return (
    <div dir="rtl" className="px-4 pt-5 pb-28">
      <h1 className="text-lg font-bold text-gray-900 mb-3">مراجعة التقرير الشهري</h1>

      <div className="flex items-center justify-between gap-2 mb-4 px-2.5 py-2 rounded-2xl bg-gradient-to-l from-brand-sky/45 to-brand-lime/45 backdrop-blur-md border border-white/60 shadow-sm">
        <div className="relative">
          <button onClick={() => { setPickerYear(monthCursor.year); setShowPicker((v) => !v); }} className="flex items-center gap-1.5">
            <CalendarDays size={20} className="text-brand-900 shrink-0" />
            <span className="text-[13px] font-bold text-brand-900 whitespace-nowrap">{monthLabel}</span>
          </button>
          {showPicker && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowPicker(false)} />
              <div className="absolute right-0 top-[34px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-3 w-64">
                <div className="flex items-center justify-between mb-2 px-1">
                  <button onClick={() => setPickerYear((y) => y - 1)} className="w-7 h-7 flex items-center justify-center text-gray-400"><ChevronRight size={16} /></button>
                  <span className="text-[12px] font-bold text-brand-900" dir="ltr">{pickerYear}</span>
                  <button onClick={() => setPickerYear((y) => y + 1)} disabled={pickerYear >= now.getFullYear()} className="w-7 h-7 flex items-center justify-center text-gray-400 disabled:opacity-20"><ChevronLeft size={16} /></button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {MONTH_NAMES_AR.map((name, i) => {
                    const m = i + 1;
                    const disabled = isFutureMonth(pickerYear, m);
                    const active = pickerYear === monthCursor.year && m === monthCursor.month;
                    return (
                      <button key={m} disabled={disabled} onClick={() => { setMonthCursor({ year: pickerYear, month: m }); setShowPicker(false); setRows(null); }} className={`py-2 rounded-lg text-[11px] font-semibold transition-colors ${active ? "bg-brand-900 text-white" : disabled ? "text-gray-300" : "bg-gray-50 text-gray-700"}`}>
                        {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
        <span className="text-[11px] text-brand-900/70">{rows ? `${rows.length} موقع` : ""}</span>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setFilter(t.key)} className={`whitespace-nowrap text-[12px] font-medium px-3.5 py-2 rounded-full flex items-center gap-1.5 transition-colors ${filter === t.key ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-500"}`}>
            {t.label}
            {t.n !== undefined && t.n > 0 && <span className={`text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center ${filter === t.key ? "bg-brand-lime text-brand-900" : "bg-brand-900 text-white"}`}>{t.n}</span>}
          </button>
        ))}
      </div>

      {rows === null ? (
        <p className="text-sm text-gray-400 text-center py-10">جارٍ التحميل...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-10">لا توجد تقارير في هذا التصنيف.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((r) => {
            const clickable = !!r.reportId && r.status !== "none";
            return (
              <button
                key={r.siteId}
                disabled={!clickable}
                onClick={() => setOpenSiteId(r.siteId)}
                className={`text-right bg-white rounded-2xl border shadow-sm px-4 py-3.5 transition-transform active:scale-[0.99] disabled:active:scale-100 ${r.status === "review" ? "border-brand-lime ring-1 ring-brand-lime/50" : "border-gray-100"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[15px] font-bold text-brand-900 truncate">{r.siteName}</p>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className={`flex items-center gap-1 text-[11px] font-medium rounded-full px-2.5 py-1 ${CHIP[r.status]}`}>
                      {(r.status === "approved" || r.status === "sent") && <BadgeCheck size={12} />}
                      {r.status === "none" ? "لم يبدأ" : STATUS_LABEL[r.status]}
                    </span>
                    {clickable && <Go size={16} className="text-gray-300" />}
                  </span>
                </div>
                {(r.submittedBy || r.reviewedBy) && (
                  <div className="mt-2 flex flex-col gap-0.5 text-[12px] text-gray-500">
                    {r.submittedBy && <p>رفعه: <span className="text-gray-700">{r.submittedBy}</span>{r.submittedAt && ` · ${fmtDateTimeAr(r.submittedAt)}`}</p>}
                    {r.reviewedBy && <p>راجعه: <span className="text-gray-700">{r.reviewedBy}</span>{r.reviewedAt && ` · ${fmtDateTimeAr(r.reviewedAt)}`}</p>}
                  </div>
                )}
                {r.lastMessage && (
                  <p className="mt-2 flex items-start gap-1.5 text-[12px] text-gray-500 bg-gray-50 rounded-xl px-2.5 py-1.5">
                    <MessageSquare size={12} className="mt-0.5 shrink-0 text-gray-400" />
                    <span className="line-clamp-2"><b className="font-medium text-gray-600">{r.lastMessage.by}:</b> {r.lastMessage.text}</span>
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}

      {openRow && (
        <MonthlyReviewDetail
          key={openRow.reportId}
          supabase={supabase}
          row={openRow}
          year={monthCursor.year}
          month={monthCursor.month}
          onClose={() => setOpenSiteId(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}

export default function TopManagementMonthlyReviewPage() {
  return (
    <Suspense fallback={<div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>}>
      <Inner />
    </Suspense>
  );
}
