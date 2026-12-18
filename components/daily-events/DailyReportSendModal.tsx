"use client";

import { useState } from "react";
import { X,Download } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type ExcelJS from "exceljs";
import { fetchMonthlyReportData,generateDailyReportWorkbook,MonthlyReportData } from "@/lib/utils/dailyReportExcel";
import { downloadWorkbook } from "@/lib/utils/monthlyAttendanceExcel";

export default function DailyReportSendModal({
  supabase,
  siteId,
  siteName,
  year,
  month,
  onClose,
  workbookGenerator = generateDailyReportWorkbook,
  reportTitle = "التقرير اليومي",
  fileLabel = "Security Daily Report",
  reports,
  onSent,
}: {
  supabase: SupabaseClient;
  siteId: string;
  siteName: string;
  year: number;
  month: number;
  onClose: () => void;
  workbookGenerator?: (data: MonthlyReportData) => Promise<ExcelJS.Workbook>;
  reportTitle?: string;
  fileLabel?: string;
  reports?: { generator: (data: MonthlyReportData) => Promise<ExcelJS.Workbook>; reportTitle: string; fileLabel: string }[];
  onSent?: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  async function handleDownload() {
    setError("");
    setWorking(true);
    try {
      const data = await fetchMonthlyReportData(supabase, siteId, siteName, year, month);
      const list = reports && reports.length > 0 ? reports : [{ generator: workbookGenerator, reportTitle, fileLabel }];
      for (const r of list) {
        const wb = await r.generator(data);
        await downloadWorkbook(wb, `${siteName} - ${r.fileLabel} - ${monthLabel}.xlsx`);
      }
      setDone(true);
      onSent?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذّر تجهيز الملف");
    }
    setWorking(false);
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[110] flex items-center justify-center p-4">
      <div dir="rtl" className="bg-white w-full max-w-sm rounded-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-3.5 border-b border-gray-100 shrink-0">
          <span className="text-sm font-bold text-gray-900">{reportTitle}</span>
          <button onClick={onClose} className="text-gray-400"><X size={18} /></button>
        </div>
        <div className="p-4 flex flex-col gap-3">
          <p className="text-[13px] text-gray-600">{siteName} · {monthLabel}</p>
          {error && <p className="text-red-600 text-[11px]">{error}</p>}
          {done && <p className="text-emerald-600 text-[11px]">✓ تم تنزيل الملف</p>}
          {!done && (
            <button
              onClick={handleDownload}
              disabled={working}
              className="w-full flex items-center justify-center gap-2 bg-[#0E1A2C] text-white text-sm font-bold py-3 rounded-xl disabled:opacity-50"
            >
              <Download size={15} strokeWidth={1.75} />
              {working ? "جارٍ تجهيز الملف..." : "تنزيل التقرير"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
