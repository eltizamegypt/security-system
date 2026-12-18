"use client";

import Link from "next/link";
import { Check,ChevronLeft } from "lucide-react";
import MonthCardButton from "@/components/attendance/MonthCardButton";
import { useMonthReviews } from "@/components/attendance/MonthReview";
import { monthKey,monthsAgo,reviewKey,MONTHS_AR } from "@/lib/utils/monthReview";

export default function MonthReviewCard({ sites }: { sites: { id: string; name: string }[] }) {
  const month = monthsAgo(1);
  const { reviews } = useMonthReviews(sites.map((s) => s.id));
  if (reviews === null || sites.length === 0) return null;
  const label = MONTHS_AR[month.month - 1];
  const done = sites.filter((s) => reviews[reviewKey(s.id, monthKey(month))]).length;
  return (
    <section dir="rtl" className="mb-4 rounded-2xl bg-white border border-gray-200 overflow-hidden" aria-label={`مراجعة ${label}`}>
      <Link href="/site-manager/attendance-review" className="flex items-center gap-2 px-4 py-3">
        <span className="flex-1 text-[13.5px] font-bold text-brand-900">مراجعة تمام {label}</span>
        {done === sites.length
          ? <span className="text-[12px] font-bold text-emerald-700 inline-flex items-center gap-1"><Check size={14} strokeWidth={3} />تمت</span>
          : <span className="text-[12px] font-bold text-amber-700">{sites.length === 1 ? "بانتظار المراجعة" : `${done} من ${sites.length}`}</span>}
        <ChevronLeft size={16} className="text-gray-400" />
      </Link>
      {sites.map((s) => (
        <div key={s.id} className="flex items-center gap-2 px-4 py-2 border-t border-gray-100">
          <span className="flex-1 min-w-0 truncate text-[12.5px] text-gray-700">{s.name}</span>
          <MonthCardButton siteId={s.id} month={month} />
        </div>
      ))}
    </section>
  );
}
