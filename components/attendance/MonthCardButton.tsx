"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Loader2,Share2 } from "lucide-react";
import { fetchMonthReviews,fetchMonthSummary,monthKey,reviewKey,type MonthReview,type MonthSummary,type YM } from "@/lib/utils/monthReview";

const MonthSummaryCard = dynamic(() => import("./MonthSummaryCard"), { ssr: false });

const DEFAULT = "h-9 px-4 rounded-xl border border-gray-300 bg-white text-brand-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-40";

export default function MonthCardButton({ siteId, month, className = DEFAULT, iconSize = 14, iconOnly = false }: {
  siteId: string; month: YM; className?: string; iconSize?: number; iconOnly?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<{ summary: MonthSummary; review: MonthReview | null } | null>(null);
  const [error, setError] = useState("");
  async function open() {
    setBusy(true); setError("");
    try {
      const [summary, reviews] = await Promise.all([fetchMonthSummary(siteId, month), fetchMonthReviews([siteId])]);
      if (summary.full <= 0) setError("لا يوجد هيكل لهذا الموقع");
      else setData({ summary, review: reviews[reviewKey(siteId, monthKey(month))] ?? null });
    } catch { setError("تعذّر تجهيز الكارت"); }
    setBusy(false);
  }
  return (
    <>
      <button type="button" onClick={(e) => { e.stopPropagation(); void open(); }} disabled={busy || !siteId} aria-label="كارت الشهر للإرسال" title="كارت الشهر" className={className}>
        {busy ? <Loader2 size={iconSize} className="animate-spin" /> : <Share2 size={iconSize} />}
        {!iconOnly && "كارت الشهر"}
      </button>
      {error && <span role="alert" className="text-[11px] font-bold text-red-600">{error}</span>}
      {data && <MonthSummaryCard siteId={siteId} month={month} summary={data.summary} review={data.review} onClose={() => setData(null)} />}
    </>
  );
}
