"use client";

import { useState,useEffect,useCallback } from "react";
import { ChevronRight,ChevronLeft,Sparkles,Send,Lock,BadgeCheck,MessageSquareWarning,X,Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
fetchMonthlyReportSourceData,
findOrCreateMonthlyReport,
isReportEditable,
type MonthlyReportSourceData,
type MonthlyReportRecord,
} from "@/lib/utils/monthlyReportData";
import {
STATUS_LABEL,fetchReportEvents,submitReport,commentReport,fmtDateTimeAr,type ReviewEvent,
} from "@/lib/utils/monthlyReportReview";
import MonthlyDeck from "@/components/monthly-report/MonthlyDeck";
import ReviewTimeline from "@/components/monthly-report/ReviewTimeline";
import { exportMonthlyReportPdf } from "@/lib/utils/monthlyReportPdf";
import { exportMonthlyReportPptx } from "@/lib/utils/monthlyReportPptx";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import { collapseUnifiedSites } from "@/lib/utils/reportScope";

type Site = { id: string; name: string };

function FileTypeIcon({ color, colorDark, label }: { color: string; colorDark: string; label: string }) {
  const gid = `g-${label}`;
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" style={{ filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.25))" }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} />
          <stop offset="100%" stopColor={colorDark} />
        </linearGradient>
      </defs>
      <path d="M5 2.5A1.5 1.5 0 0 1 6.5 1H14l5 5v14.5A1.5 1.5 0 0 1 17.5 22h-11A1.5 1.5 0 0 1 5 20.5v-18z" fill={`url(#${gid})`} />
      <path d="M5 20.5v-2a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18.5v2A1.5 1.5 0 0 1 17.5 22h-11A1.5 1.5 0 0 1 5 20.5z" fill="rgba(0,0,0,0.18)" />
      <path d="M6.5 1.05A1.5 1.5 0 0 0 5 2.5v.6a1.5 1.5 0 0 1 1.5-1.45H14v-.6z" fill="rgba(255,255,255,0.35)" />
      <path d="M14 1v4.5A1.5 1.5 0 0 0 15.5 7H19L14 1z" fill="rgba(255,255,255,0.55)" />
      <path d="M14 1v4.5A1.5 1.5 0 0 0 15.5 7H19" fill="none" stroke="rgba(0,0,0,0.12)" strokeWidth="0.4" />
      <text x="12" y="16.5" fontSize="6.5" fontWeight="700" fill="#ffffff" textAnchor="middle" fontFamily="Arial, sans-serif" style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,0.25)", strokeWidth: 0.4 } as React.CSSProperties}>{label}</text>
    </svg>
  );
}

export default function MonthlyReportPortal({ allowSlideManage = true, embedded }: { allowSlideManage?: boolean; embedded?: { siteId: string; period: string } }) {
  const desk = false;
  const supabase = createClient();

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);

  const [monthCursor, setMonthCursor] = useState(() => {
    if (embedded) { const [y, m] = embedded.period.split("-").map(Number); return { year: y, month: m }; }
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });

  const [report, setReport] = useState<MonthlyReportRecord | null>(null);
  const [source, setSource] = useState<MonthlyReportSourceData | null>(null);
  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingPptx, setExportingPptx] = useState(false);
  const [showDeck, setShowDeck] = useState(false);
  const [showSubmit, setShowSubmit] = useState(false);
  const [submitNote, setSubmitNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }
    const { data: assignRows } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    const list = await collapseUnifiedSites(supabase, (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar })));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? (embedded ? list.find((x) => x.id === embedded.siteId) : undefined) ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  useEffect(() => {
    if (!desk || embedded) return;
    const m = /^(\d{4})-(\d{2})$/.exec(new URLSearchParams(window.location.search).get("period") ?? "");
    if (m) setMonthCursor({ year: Number(m[1]), month: Number(m[2]) });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadData = useCallback(async () => {
    if (!selectedSite) return;
    setLoadingData(true);
    const rep = await findOrCreateMonthlyReport(supabase, selectedSite.id, monthCursor.year, monthCursor.month);
    setReport(rep);
    const [src, evs] = await Promise.all([
      fetchMonthlyReportSourceData(selectedSite.id, selectedSite.name, monthCursor.year, monthCursor.month, rep?.id ?? null),
      rep ? fetchReportEvents(supabase, rep.id) : Promise.resolve([] as ReviewEvent[]),
    ]);
    setSource(src);
    setEvents(evs);
    setLoadingData(false);
  }, [selectedSite, monthCursor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadData(); }, [loadData]);

  useLiveRefresh({
    name: "sm-monthly-report",
    tables: report
      ? [
          { table: "monthly_reports", filter: `id=eq.${report.id}` },
          { table: "monthly_report_events", filter: `monthly_report_id=eq.${report.id}` },
        ]
      : [],
    enabled: !!report,
    onRefresh: () => loadData(),
  });

  async function doSubmit() {
    if (!report) return;
    setSubmitting(true);
    setSubmitError(null);
    const res = await submitReport(supabase, report.id, submitNote);
    setSubmitting(false);
    if (!res.ok) { setSubmitError("تعذّر رفع التقرير. أعد المحاولة."); return; }
    setShowSubmit(false);
    setSubmitNote("");
    loadData();
  }

  async function handleExportPdf() {
    if (!source) return;
    setExportingPdf(true);
    try {
      await exportMonthlyReportPdf(source);
    } finally {
      setExportingPdf(false);
    }
  }

  async function handleExportPptx() {
    if (!source) return;
    setExportingPptx(true);
    try {
      const mode = await exportMonthlyReportPptx(source);
      if (mode === "images") alert("تعذّر إنتاج نسخة قابلة للتعديل، فتم تصدير نسخة بصور الشرائح بدلًا منها.");
    } finally {
      setExportingPptx(false);
    }
  }

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">لا توجد مواقع معيّنة لك حاليًا.</p></div>;

  const monthTitle = new Date(monthCursor.year, monthCursor.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });
  const status = report?.status;
  const editable = isReportEditable(status);
  const approved = status === "approved" || status === "sent";
  const lastReturn = [...events].reverse().find((e) => e.kind === "returned");
  const approvedEvent = [...events].reverse().find((e) => e.kind === "approved");

  return (
    <div dir="rtl" className={embedded ? "" : desk ? "max-w-5xl mx-auto px-6 pt-6 pb-10" : "px-4 pt-5 pb-40"}>
      {!embedded && (<>
      <div className="mb-4">
        <h1 className="text-lg font-bold text-gray-900">التقرير الشهري</h1>
        <p className="text-[11px] text-gray-400 -mt-0.5" dir="ltr">Monthly Report</p>
      </div>

      {sites.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
          {sites.map((s) => (
            <button key={s.id} onClick={() => setSelectedSite(s)} className={`text-xs whitespace-nowrap px-3.5 py-2 rounded-full font-medium transition-colors ${selectedSite?.id === s.id ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-500"}`}>
              {s.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between bg-white rounded-2xl border border-gray-100 shadow-sm px-2 py-1.5 mb-4">
        <button onClick={() => setMonthCursor((m) => (m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 }))} aria-label="الشهر السابق" className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 active:bg-gray-100">
          <ChevronRight size={20} />
        </button>
        <span className="text-[14px] font-bold text-brand-900">{monthTitle}</span>
        <button onClick={() => setMonthCursor((m) => (m.month === 12 ? { year: m.year + 1, month: 1 } : { year: m.year, month: m.month + 1 }))} aria-label="الشهر التالي" className="w-10 h-10 rounded-xl flex items-center justify-center text-gray-500 active:bg-gray-100">
          <ChevronLeft size={20} />
        </button>
      </div>

      </>)}

      <div className={desk && !embedded ? "grid grid-cols-2 gap-6 items-start" : ""}>
      <div>
      <div className="relative overflow-hidden rounded-3xl bg-brand-900 text-white px-5 py-6 shadow-lg">
        <span className="absolute -left-8 -bottom-10 w-40 h-40 rounded-[28px] rotate-45 bg-brand-lime/10" aria-hidden />
        <span className="absolute left-16 -bottom-16 w-40 h-40 rounded-[28px] rotate-45 bg-brand-sky/10" aria-hidden />
        <div className="relative">
          <div className="flex items-center justify-between">
            <p className="text-[12px] text-white/60">{selectedSite?.name}</p>
            {status && (
              <span className={`flex items-center gap-1 text-[11px] font-medium rounded-full px-2.5 py-1 ${approved ? "bg-brand-lime text-brand-900" : status === "returned" ? "bg-amber-400/25 text-amber-200" : editable ? "bg-brand-lime/20 text-brand-lime" : "bg-brand-sky/20 text-brand-sky"}`}>
                {approved ? <BadgeCheck size={12} /> : !editable && <Lock size={11} />}
                {STATUS_LABEL[status]}
              </span>
            )}
          </div>
          <h2 className="text-[22px] font-bold mt-1.5 leading-tight">تقرير شهر {monthTitle}</h2>
          <p className="text-[12px] text-white/60 mt-1.5">
            {loadingData || !source ? "جارٍ تجهيز التقرير…" : `${source.catalog.length} شريحة · تُعدّ شريحة بشريحة مع معاينة حيّة`}
          </p>
          <button
            onClick={() => setShowDeck(true)}
            disabled={loadingData || !source}
            className="mt-5 w-full flex items-center justify-center gap-2 rounded-2xl bg-brand-lime text-brand-900 text-[15px] font-bold py-3.5 active:scale-[0.98] transition-transform disabled:opacity-50"
          >
            <Sparkles size={17} strokeWidth={2} /> {editable ? "إعداد التقرير" : "عرض التقرير"}
          </button>
        </div>
      </div>
      </div>
      <div>

      {status === "returned" && (
        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3.5">
          <MessageSquareWarning size={18} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-amber-900">أعادت الإدارة العليا التقرير للتعديل</p>
            {lastReturn?.message && <p className="text-[13px] leading-relaxed text-amber-900/90 mt-1 whitespace-pre-wrap">{lastReturn.message}</p>}
            <p className="text-[11px] text-amber-800/70 mt-1.5">عدّل ما يلزم ثم ارفع التقرير من جديد.</p>
          </div>
        </div>
      )}

      {approved && (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-brand-lime-soft border border-brand-lime/70 px-4 py-3.5">
          <span className="w-11 h-11 rounded-full bg-brand-lime flex items-center justify-center shrink-0"><BadgeCheck size={24} className="text-brand-900" /></span>
          <div className="min-w-0">
            <p className="text-[14px] font-bold text-brand-900">تم اعتماد تقرير هذا الشهر</p>
            <p className="text-[12px] text-brand-900/70 mt-0.5">
              {approvedEvent ? `${approvedEvent.actorName} · ${fmtDateTimeAr(approvedEvent.createdAt)}` : "من الإدارة العليا"}
            </p>
          </div>
        </div>
      )}

      {status === "review" && (
        <div className="mt-4 flex items-center gap-2.5 rounded-2xl bg-brand-sky-soft border border-brand-sky/40 px-4 py-3">
          <Lock size={15} className="text-brand-sky-dark shrink-0" />
          <p className="text-[12.5px] text-brand-900">التقرير عند الإدارة العليا للمراجعة — التحرير مقفول حتى يصلك الرد.</p>
        </div>
      )}

      {report && (events.length > 0 || !editable) && (
        <div className="mt-4 bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-4">
          <h3 className="text-[13px] font-bold text-brand-900 mb-3">سجل المراجعة</h3>
          <ReviewTimeline
            events={events}
            placeholder="اكتب ردًا للإدارة العليا…"
            onComment={async (t) => { const r = await commentReport(supabase, report.id, t); if (r.ok) await loadData(); return r.ok; }}
          />
        </div>
      )}

      {report && (
        <div className={desk ? "mt-4 flex items-stretch gap-1.5 bg-brand-900 rounded-2xl p-1.5" : "fixed bottom-[42px] right-4 left-4 flex items-stretch gap-1.5 bg-brand-900 rounded-2xl p-1.5"} style={{ height: 60 }}>
          <button
            onClick={() => { setSubmitError(null); setShowSubmit(true); }}
            disabled={!editable || loadingData}
            className="flex-1 flex items-center justify-center gap-2 text-white text-sm font-bold disabled:opacity-60 rounded-xl active:bg-white/5"
          >
            {approved ? <BadgeCheck size={17} className="text-brand-lime" /> : <Send size={16} strokeWidth={1.75} />}
            {status === "review" ? "بانتظار مراجعة الإدارة العليا" : approved ? (status === "sent" ? "معتمد ومُرسَل" : "معتمد") : status === "returned" ? "إعادة الرفع للمراجعة" : "رفع للإدارة العليا للمراجعة"}
          </button>
          <div className="flex items-stretch bg-white/[0.07] rounded-xl px-0.5 shrink-0">
            <button onClick={handleExportPdf} disabled={exportingPdf || !source} title="تصدير PDF" className={`${desk ? "px-3" : "w-12"} flex items-center justify-center disabled:opacity-50 rounded-lg active:bg-white/10`}>
              <FileTypeIcon color="#F2483A" colorDark="#B9291D" label="PDF" />
              {desk && <span className="text-[11px] text-white/80 ms-1">PDF</span>}
            </button>
            <button onClick={handleExportPptx} disabled={exportingPptx || !source} title="تصدير PowerPoint" className={`${desk ? "px-3" : "w-12"} flex items-center justify-center disabled:opacity-50 rounded-lg active:bg-white/10`}>
              <FileTypeIcon color="#E8743B" colorDark="#B8501F" label="PPT" />
              {desk && <span className="text-[11px] text-white/80 ms-1">PowerPoint</span>}
            </button>
          </div>
        </div>
      )}
      </div>
      </div>

      {showSubmit && (
        <div dir="rtl" className={`fixed inset-0 z-[70] flex flex-col ${desk ? "justify-center items-center" : "justify-end"}`} onClick={() => !submitting && setShowSubmit(false)}>
          <div className="absolute inset-0 bg-black/55" />
          <div className={`relative bg-gray-50 px-5 pt-3 pb-7 shadow-2xl ${desk ? "rounded-3xl w-full max-w-lg" : "rounded-t-3xl"}`} onClick={(e) => e.stopPropagation()}>
            {!desk && <div className="flex justify-center pb-3"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>}
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-[16px] font-bold text-brand-900">رفع التقرير للإدارة العليا</h3>
              <button onClick={() => setShowSubmit(false)} disabled={submitting} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center active:scale-90 transition-all disabled:opacity-50"><X size={16} className="text-white" strokeWidth={2.5} /></button>
            </div>
            <p className="text-[12.5px] text-gray-500 mb-3">سيصل التقرير لأحمد الجندى للمراجعة، ويُقفل التحرير حتى يعتمده أو يعيده إليك.</p>
            <textarea
              value={submitNote}
              onChange={(e) => setSubmitNote(e.target.value)}
              rows={3}
              placeholder="ملاحظة للمراجع (اختيارية)"
              className="w-full resize-none text-[13px] bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 outline-none focus:border-brand-sky"
            />
            {submitError && <p className="text-[12px] text-red-600 mt-2">{submitError}</p>}
            <button onClick={doSubmit} disabled={submitting} className="mt-3 w-full h-12 rounded-full bg-brand-900 text-white text-[14px] font-medium flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform">
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />} رفع للمراجعة
            </button>
          </div>
        </div>
      )}

      {showDeck && source && (
        <MonthlyDeck
          source={source}
          supabase={supabase}
          reportId={report?.id ?? null}
          locked={!editable}
          onClose={() => setShowDeck(false)}
          onSaved={loadData}
          onCatalogChanged={loadData}
          allowSlideManage={allowSlideManage}
          onSend={() => { setShowDeck(false); setShowSubmit(true); }}
        />
      )}
    </div>
  );
}
