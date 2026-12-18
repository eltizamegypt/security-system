"use client";

import MonthlyReportPortal from "@/components/monthly-report/MonthlyReportPortal";
import { useCapabilities } from "@/lib/utils/useCapabilities";

export default function OpcMonthlyReportPage() {
  const { has, ready } = useCapabilities();
  if (!ready) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (!has("monthly_report.opc_edit")) {
    return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">هذه الشاشة غير مفعّلة لحسابك.</p></div>;
  }
  return <MonthlyReportPortal allowSlideManage={has("monthly_report.opc_slides")} />;
}
