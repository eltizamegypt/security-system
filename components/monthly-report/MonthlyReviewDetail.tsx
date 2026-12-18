"use client";

import { useEffect,useState } from "react";
import { X,Eye,Loader2,BadgeCheck,Undo2,User2,Send } from "lucide-react";
import type { createClient } from "@/lib/supabase/client";
import { fetchMonthlyReportSourceData,type MonthlyReportSourceData } from "@/lib/utils/monthlyReportData";
import {
STATUS_LABEL,fetchReportEvents,reviewReport,fmtDateTimeAr,type ReviewEvent,type SiteReportRow,
} from "@/lib/utils/monthlyReportReview";
import ReviewTimeline from "@/components/monthly-report/ReviewTimeline";
import MonthlyReportSlidePreview from "@/components/monthly-report/MonthlyReportSlidePreview";
import { exportMonthlyReportPdf } from "@/lib/utils/monthlyReportPdf";
import { exportMonthlyReportPptx } from "@/lib/utils/monthlyReportPptx";

type Supabase = ReturnType<typeof createClient>;

export default function MonthlyReviewDetail({
  supabase, row, year, month, onClose, onChanged,
}: {
  supabase: Supabase;
  row: SiteReportRow;
  year: number;
  month: number;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const reportId = row.reportId!;
  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [status, setStatus] = useState(row.status);
  const [source, setSource] = useState<MonthlyReportSourceData | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [action, setAction] = useState<"approve" | "return" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const monthTitle = new Date(year, month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  async function reload() {
    setEvents(await fetchReportEvents(supabase, reportId));
  }
  useEffect(() => { reload(); }, [reportId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function ensureSource(): Promise<MonthlyReportSourceData | null> {
    if (source) return source;
    setLoadingSource(true);
    try {
      const src = await fetchMonthlyReportSourceData(row.siteId, row.siteName, year, month, reportId);
      setSource(src);
      return src;
    } finally {
      setLoadingSource(false);
    }
  }

  async function openPreview() {
    if (await ensureSource()) setShowPreview(true);
  }

  async function doExport() {
    const src = await ensureSource();
    if (!src) return;
    setExporting(true);
    try { await exportMonthlyReportPdf(src); } finally { setExporting(false); }
  }

  async function doExportPptx() {
    const src = await ensureSource();
    if (!src) return;
    setExporting(true);
    try {
      const mode = await exportMonthlyReportPptx(src);
      if (mode === "images") alert("تعذّر إنتاج نسخة قابلة للتعديل، فتم تصدير نسخة بصور الشرائح بدلًا منها.");
    } finally { setExporting(false); }
  }

  async function confirmAction() {
    if (!action) return;
    if (action === "return" && !note.trim()) { setError("اكتب ملاحظة توضّح المطلوب تعديله."); return; }
    setBusy(true);
    setError(null);
    const res = await reviewReport(supabase, reportId, action, note);
    setBusy(false);
    if (!res.ok) { setError("تعذّر تنفيذ الإجراء. ربما تغيّرت حالة التقرير."); return; }
    setStatus(action === "approve" ? "approved" : "returned");
    setAction(null);
    setNote("");
    await reload();
    await onChanged();
  }

  const chip: Record<string, string> = {
    review: "bg-brand-sky-soft text-brand-sky-dark",
    returned: "bg-amber-100 text-amber-700",
    approved: "bg-brand-lime text-brand-900",
    sent: "bg-brand-lime text-brand-900",
    draft: "bg-gray-100 text-gray-500",
  };

  return (
    <div dir="rtl" className="fixed inset-0 z-[60] bg-gray-50 flex flex-col">
      <div className="bg-brand-900 text-white px-4 pt-4 pb-4 shrink-0">
        <div className="max-w-2xl mx-auto w-full flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-white/60">تقرير شهر {monthTitle}</p>
            <h2 className="text-[20px] font-bold leading-tight mt-0.5 truncate">{row.siteName}</h2>
            <span className={`inline-block mt-2 text-[11px] font-medium rounded-full px-2.5 py-1 ${chip[status] ?? chip.draft}`}>
              {status === "none" ? "لم يُرفع" : STATUS_LABEL[status as keyof typeof STATUS_LABEL]}
            </span>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center shrink-0">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div className="max-w-2xl mx-auto w-full flex flex-col gap-4">
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
            <div className="flex items-center gap-3 px-4 py-3">
              <User2 size={16} className="text-brand-sky-dark shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] text-gray-400">رفعه للمراجعة</p>
                <p className="text-[13px] text-gray-800">{row.submittedBy ? `${row.submittedBy}${row.submittedAt ? ` · ${fmtDateTimeAr(row.submittedAt)}` : ""}` : "لم يُرفع بعد"}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 px-4 py-3">
              <BadgeCheck size={16} className="text-brand-lime-dark shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] text-gray-400">آخر مراجعة</p>
                <p className="text-[13px] text-gray-800">{row.reviewedBy ? `${row.reviewedBy}${row.reviewedAt ? ` · ${fmtDateTimeAr(row.reviewedAt)}` : ""}` : "لم تتم بعد"}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button onClick={openPreview} disabled={loadingSource} className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-gray-200 text-brand-900 text-[13px] font-medium py-3.5 active:scale-[0.98] transition-transform disabled:opacity-60">
              {loadingSource ? <Loader2 size={16} className="animate-spin" /> : <Eye size={16} />} معاينة التقرير
            </button>
            <button onClick={doExport} disabled={loadingSource || exporting} className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-gray-200 text-brand-900 text-[13px] font-medium py-3.5 active:scale-[0.98] transition-transform disabled:opacity-60">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <span className="text-[11px] font-bold text-red-600 border border-red-300 rounded px-1">PDF</span>} {exporting ? "جارٍ التصدير…" : "تصدير PDF"}
            </button>
            <button onClick={doExportPptx} disabled={loadingSource || exporting} className="flex items-center justify-center gap-2 rounded-2xl bg-white border border-gray-200 text-brand-900 text-[13px] font-medium py-3.5 active:scale-[0.98] transition-transform disabled:opacity-60">
              {exporting ? <Loader2 size={16} className="animate-spin" /> : <span className="text-[11px] font-bold text-orange-600 border border-orange-300 rounded px-1">PPT</span>} {exporting ? "جارٍ التصدير…" : "تصدير PPT"}
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-4">
            <h3 className="text-[13px] font-bold text-brand-900 mb-3">سجل المراجعة والتعليقات</h3>
            <ReviewTimeline
              events={events}
              placeholder="اكتب تعليقًا على التقرير…"
              onComment={async (t) => { const r = await reviewReport(supabase, reportId, "comment", t); if (r.ok) { await reload(); await onChanged(); } return r.ok; }}
            />
          </div>
          <div style={{ height: status === "review" ? 84 : 8 }} />
        </div>
      </div>

      {status === "review" && !action && (
        <div className="shrink-0 bg-white border-t border-gray-100 px-4 pt-3 pb-6">
          <div className="max-w-2xl mx-auto w-full grid grid-cols-2 gap-3">
            <button onClick={() => { setAction("return"); setError(null); }} className="flex items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 text-amber-800 text-[14px] font-bold py-3.5 active:scale-[0.98] transition-transform">
              <Undo2 size={17} /> إرجاع للتعديل
            </button>
            <button onClick={() => { setAction("approve"); setError(null); }} className="flex items-center justify-center gap-2 rounded-2xl bg-brand-lime text-brand-900 text-[14px] font-bold py-3.5 active:scale-[0.98] transition-transform">
              <BadgeCheck size={18} /> اعتماد
            </button>
          </div>
        </div>
      )}

      {action && (
        <div className="fixed inset-0 z-[70] flex flex-col justify-end" onClick={() => !busy && setAction(null)}>
          <div className="absolute inset-0 bg-black/55" />
          <div className="relative bg-gray-50 rounded-t-3xl px-5 pt-3 pb-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-center pb-3"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>
            <h3 className="text-[16px] font-bold text-brand-900">{action === "approve" ? "اعتماد التقرير" : "إرجاع التقرير للتعديل"}</h3>
            <p className="text-[12.5px] text-gray-500 mt-1 mb-3">
              {action === "approve" ? "سيظهر ختم الاعتماد لمدير الموقع وعلى غلاف التقرير، ويُتاح إرساله بالإيميل." : "سيُفتح التحرير لمدير الموقع مع ظهور ملاحظتك له."}
            </p>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              autoFocus
              placeholder={action === "approve" ? "ملاحظة (اختيارية)" : "اكتب المطلوب تعديله"}
              className="w-full resize-none text-[13px] bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 outline-none focus:border-brand-sky"
            />
            {error && <p className="text-[12px] text-red-600 mt-2">{error}</p>}
            <div className="grid grid-cols-2 gap-3 mt-3">
              <button onClick={() => setAction(null)} disabled={busy} className="h-12 rounded-full border border-gray-300 text-gray-600 text-[14px] disabled:opacity-50">تراجع</button>
              <button onClick={confirmAction} disabled={busy} className={`h-12 rounded-full text-[14px] font-bold flex items-center justify-center gap-2 disabled:opacity-60 ${action === "approve" ? "bg-brand-lime text-brand-900" : "bg-amber-500 text-white"}`}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : action === "approve" ? <BadgeCheck size={16} /> : <Send size={15} />}
                {action === "approve" ? "تأكيد الاعتماد" : "إرجاع"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPreview && source && <MonthlyReportSlidePreview source={source} onClose={() => setShowPreview(false)} />}
    </div>
  );
}
