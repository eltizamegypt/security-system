"use client";

import { useEffect,useState } from "react";
import dynamic from "next/dynamic";
import { Table2,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mySiteIds } from "@/lib/utils/siteScope";
import { MonthReviewPanel,useMonthReviews } from "./MonthReview";
import EditHelpButton from "./EditHelpButton";
import DayEditPicker from "./DayEditPicker";
import { monthKey,monthsAgo,reviewKey,MONTHS_AR,type YM } from "@/lib/utils/monthReview";

const MonthlySheet = dynamic(() => import("./MonthlyGridPage"), { ssr: false });

type Site = { id: string; name: string };

export default function MonthReviewScreen() {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [month, setMonth] = useState<YM>(() => monthsAgo(1));
  const [open, setOpen] = useState<Site | null>(null);
  const [version, setVersion] = useState(0);
  const { reviews, reload } = useMonthReviews((sites ?? []).map((s) => s.id));

  useEffect(() => {
    (async () => {
      const [scope, res] = await Promise.all([mySiteIds(), createClient().from("sites").select("id, name_ar").eq("status", "active").order("name_ar")]);
      setSites(((res.data ?? []) as { id: string; name_ar: string }[]).filter((s) => !scope || scope.includes(s.id)).map((s) => ({ id: s.id, name: s.name_ar })));
    })();
  }, []);

  const months = [1, 2, 3, 4, 5, 6].map(monthsAgo);
  const label = `${MONTHS_AR[month.month - 1]} ${month.year}`;
  const done = (sites ?? []).filter((s) => reviews?.[reviewKey(s.id, monthKey(month))]).length;

  return (
    <div dir="rtl" className="px-4 py-4 lg:px-8 lg:py-6 space-y-4 max-w-[1100px] mx-auto">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <h2 className="text-[18px] font-extrabold text-brand-900">مراجعة التمام</h2>
          <p className="text-[12.5px] text-gray-500 mt-1">راجع الشهر المنتهي قبل الفاتورة، وأرسل كارت الشهر.</p>
        </div>
        <EditHelpButton />
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="الشهور المنتهية">
        {months.map((m, i) => {
          const on = monthKey(m) === monthKey(month);
          const all = !!sites?.length && sites.every((s) => reviews?.[reviewKey(s.id, monthKey(m))]);
          return (
            <button key={monthKey(m)} role="tab" aria-selected={on} onClick={() => setMonth(m)}
              className={`shrink-0 h-10 px-4 rounded-xl border text-[13px] font-bold inline-flex items-center gap-2 ${on ? "bg-brand-900 text-white border-brand-900" : "bg-white text-brand-900 border-gray-200"}`}>
              {MONTHS_AR[m.month - 1]}
              {all && <span className={on ? "text-brand-lime" : "text-emerald-600"} aria-label="تمت مراجعته">✓</span>}
              {i === 0 && !all && reviews !== null && <span className="w-2 h-2 rounded-full bg-amber-500" aria-label="بانتظار المراجعة" />}
            </button>
          );
        })}
      </div>
      {sites === null || reviews === null ? <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" /> : sites.length === 0 ? (
        <p className="py-16 text-center text-[13px] text-gray-500">لا توجد مواقع معيّنة لك.</p>
      ) : (
        <>
          <p className="text-[12.5px] font-bold text-gray-600">{label} · تمت مراجعة {done} من {sites.length}</p>
          <div className="grid gap-3 lg:grid-cols-2 items-start">
            {sites.map((s) => (
              <MonthReviewPanel key={`${s.id}${monthKey(month)}${version}`} siteId={s.id} month={month} title={s.name} reviews={reviews} reload={reload}>
                <DayEditPicker siteId={s.id} siteName={s.name} month={month} onSaved={() => { setVersion((v) => v + 1); void reload(); }} />
                <button onClick={() => setOpen(s)} className="h-9 px-4 rounded-xl border border-gray-300 bg-white text-brand-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 active:scale-95"><Table2 size={14} />فتح الجدول</button>
              </MonthReviewPanel>
            ))}
          </div>
        </>
      )}
      {open && sites && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-3" onClick={() => setOpen(null)}>
          <div className="absolute inset-0 bg-black/60" />
          <div className="relative w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl bg-gray-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-3 bg-white">
              <span className="text-sm font-bold text-brand-900 truncate">{open.name}</span>
              <button onClick={() => setOpen(null)} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90 shrink-0"><X size={16} /></button>
            </div>
            <div className="flex-1 overflow-y-auto py-3">
              <MonthlySheet role="sm" variant="compact" initialMonth={month} externalSites={sites} externalSiteId={open.id} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
