"use client";

import { useCallback,useEffect,useState } from "react";
import dynamic from "next/dynamic";
import { Check,Share2 } from "lucide-react";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import {
fetchMonthReviews,fetchMonthSummary,markMonthReviewed,unmarkMonthReviewed,monthKey,reviewKey,
MONTHS_AR,type MonthReview,type MonthSummary,type YM
} from "@/lib/utils/monthReview";

const MonthSummaryCard = dynamic(() => import("./MonthSummaryCard"), { ssr: false });

export function useMonthReviews(siteIds: string[]) {
  const key = siteIds.join(",");
  const [reviews, setReviews] = useState<Record<string, MonthReview> | null>(null);
  const reload = useCallback(async () => setReviews(await fetchMonthReviews(key ? key.split(",") : [])), [key]);
  useEffect(() => { void reload(); }, [reload]);
  useLiveRefresh({ name: "month-reviews", tables: ["attendance_month_reviews"], silent: true, onRefresh: reload });
  return { reviews, reload };
}

export function useMonthSummary(siteId: string, m: YM, enabled = true) {
  const k = `${siteId}|${monthKey(m)}`;
  const [state, setState] = useState<{ k: string; s: MonthSummary } | null>(null);
  const load = useCallback(async () => {
    if (!siteId || !enabled) return;
    const s = await fetchMonthSummary(siteId, { year: m.year, month: m.month });
    setState({ k: `${siteId}|${monthKey(m)}`, s });
  }, [siteId, m.year, m.month, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  useLiveRefresh({ name: "month-summary", tables: siteId ? [{ table: "attendance", filter: `site_id=eq.${siteId}` }] : [], enabled: !!siteId && enabled, debounceMs: 1500, silent: true, onRefresh: load });
  return state?.k === k ? state.s : null;
}

const SHIFT_AR = { day: "نهاري", night: "ليلي" } as const;

export function MonthReviewPanel({ siteId, month, title, reviews, reload, canMark = true, children }: {
  siteId: string; month: YM; title: string; reviews: Record<string, MonthReview> | null; reload: () => Promise<void> | void; canMark?: boolean; children?: React.ReactNode;
}) {
  const summary = useMonthSummary(siteId, month);
  const review = reviews?.[reviewKey(siteId, monthKey(month))] ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showOpen, setShowOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  async function act(fn: () => Promise<string | null>) {
    setBusy(true); setError("");
    const err = await fn();
    if (err) setError(err); else await reload();
    setBusy(false);
  }
  const incomplete = summary ? summary.pending + summary.missing : 0;
  return (
    <div className="rounded-2xl bg-white border border-gray-200 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[14px] font-bold text-brand-900 truncate">{title}</p>
        {summary && <p className="text-[18px] font-extrabold text-brand-900 tabular-nums shrink-0">{summary.pct ?? "—"}٪</p>}
      </div>
      {!summary ? <div className="mt-2 h-10 rounded-lg bg-gray-100 animate-pulse" /> : (
        <>
          <div className="mt-1.5 h-1.5 rounded-full bg-gray-100 overflow-hidden"><div className="h-full rounded-full bg-brand-900" style={{ width: `${Math.min(100, summary.pct ?? 0)}%` }} /></div>
          <p className="mt-2 text-[12px] text-gray-600 tabular-nums">
            الحضور {summary.present.toLocaleString("en-US")} من {summary.full.toLocaleString("en-US")} · العجز {Math.max(0, summary.full - summary.present).toLocaleString("en-US")}
          </p>
          <p className="mt-1 text-[12px] text-gray-600">
            ورديات معتمدة {summary.approved} من {summary.expected}
            {incomplete > 0 && (
              <button onClick={() => setShowOpen((v) => !v)} aria-expanded={showOpen} className="mr-2 font-bold text-amber-700 underline underline-offset-4">
                {[summary.pending ? `${summary.pending} بانتظار الاعتماد` : "", summary.missing ? `${summary.missing} غير مسجّلة` : ""].filter(Boolean).join(" · ")}
              </button>
            )}
          </p>
          {showOpen && incomplete > 0 && (
            <ul className="mt-2 max-h-36 overflow-y-auto rounded-lg bg-gray-50 px-3 py-1.5">
              {summary.open.map((o) => <li key={`${o.day}${o.shift}`} className="flex justify-between py-1 text-[12px] text-gray-700"><span>{o.day} {MONTHS_AR[month.month - 1]} · {SHIFT_AR[o.shift]}</span><span className={o.kind === "pending" ? "font-bold text-amber-700" : "text-gray-500"}>{o.kind === "pending" ? "بانتظار الاعتماد" : "غير مسجّلة"}</span></li>)}
            </ul>
          )}
        </>
      )}
      <div className="mt-3 flex items-center gap-2 flex-wrap">
        {review ? (
          <>
            <p className="flex-1 min-w-0 text-[12px] font-bold text-emerald-700 inline-flex items-center gap-1.5"><Check size={14} strokeWidth={3} />تمت المراجعة{review.reviewer ? ` · ${review.reviewer}` : ""} · {new Date(review.at).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}</p>
            {canMark && <button disabled={busy} onClick={() => act(() => unmarkMonthReviewed(review.id))} className="text-[12px] font-bold text-gray-500 underline underline-offset-4 disabled:opacity-40">تراجع</button>}
          </>
        ) : canMark && (
          <button disabled={busy || !summary || reviews === null} onClick={() => act(() => markMonthReviewed(siteId, monthKey(month)))} className="h-9 px-4 rounded-xl bg-brand-900 text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-40">
            <Check size={14} strokeWidth={3} />{busy ? "جارٍ الحفظ" : "تمت المراجعة"}
          </button>
        )}
        {summary && summary.full > 0 && (
          <button onClick={() => setCardOpen(true)} className="h-9 px-4 rounded-xl border border-brand-900 bg-brand-lime text-brand-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 active:scale-95"><Share2 size={14} />كارت الشهر</button>
        )}
        {children}
      </div>
      {cardOpen && summary && <MonthSummaryCard siteId={siteId} month={month} summary={summary} review={review} onClose={() => setCardOpen(false)} />}
      {error && <p role="alert" className="mt-2 text-[12px] font-bold text-red-600">{error}</p>}
    </div>
  );
}
