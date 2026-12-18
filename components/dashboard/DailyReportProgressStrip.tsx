"use client";

import { useSiteManagerDashboard } from "@/components/dashboard/SiteManagerDashboardProvider";
import { CalendarCheck2,Building2 } from "lucide-react";

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function DailyReportProgressStrip() {
  const { loading, monthDataLoading, sites, selectedSite, cycleSite, lastReportSentDate } =
    useSiteManagerDashboard();
  const lastSentDate = lastReportSentDate;

  if (loading || monthDataLoading || sites.length === 0 || !selectedSite) return null;

  const today = new Date();
  const todayStr = toLocalDateStr(today);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthLabel = today.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const days = Array.from({ length: daysInMonth }, (_, i) => {
    const dayNum = i + 1;
    const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
    let status: "sent" | "pending" | "future" = "future";
    if (dateStr < todayStr) {
      status = lastSentDate && dateStr <= lastSentDate ? "sent" : "pending";
    }
    return { dayNum, status };
  });

  const coveredCount = days.filter((d) => d.status === "sent").length;
  const pendingCount = days.filter((d) => d.status === "pending").length;

  return (
    <div dir="rtl" className="mb-4">
      <div className="flex items-center justify-between mb-1.5 px-1">
        <div className="flex items-center gap-1.5">
          <CalendarCheck2 size={14} className="text-brand-900" />
          <span className="text-[12px] font-bold text-brand-900">متابعة التقرير اليومي</span>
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
          {days.map((d) => (
            <div
              key={d.dayNum}
              title={`${d.dayNum} ${monthLabel} — ${d.status === "sent" ? "اتبعت" : d.status === "pending" ? "معلّق" : "—"}`}
              className={`w-5 h-6 rounded-md flex items-center justify-center text-[8px] font-bold shrink-0 ${
                d.status === "sent"
                  ? "bg-emerald-500 text-white"
                  : d.status === "pending"
                    ? "bg-amber-400 text-white"
                    : "bg-gray-100 text-gray-300"
              }`}
            >
              {d.dayNum}
            </div>
          ))}
        </div>
      </div>

      <p className="text-[10px] text-gray-400 mt-1 px-1">
        {pendingCount > 0 ? `${coveredCount} يوم اتبعت · ${pendingCount} يوم معلّق` : `${coveredCount} يوم اتبعت — النظام كله متابَع`}
      </p>
    </div>
  );
}
