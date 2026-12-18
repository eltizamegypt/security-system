"use client";

import { useEffect,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { Download,Share2,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useCardLogo,waitForCardLogo } from "@/lib/utils/cardLogo";
import { fetchMonthSummary,type MonthReview,type MonthSummary,type YM } from "@/lib/utils/monthReview";

const num = (n: number) => n.toLocaleString("en-US");
const toneOf = (p: number) => (p >= 100 ? "#97C459" : p >= 75 ? "#C4DA00" : "#F09595");
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Prev = { pct: number | null; label: string } | undefined;

const MUTED = "#8891A3";
const LINE = "1px solid rgba(255,255,255,0.08)";

function Bar({ children }: { children: React.ReactNode }) {
  return <div style={{ background: "linear-gradient(90deg,#42C8D3,#C4DA00)", color: "#0E1A2C", fontSize: 10, fontWeight: 700, letterSpacing: 0.5, padding: "4px 10px", borderRadius: 6, marginBottom: 4 }}>{children}</div>;
}

function Table({ head, rows, total }: { head: [string, string, string, string]; rows: { name: string; req: number; have: number }[]; total?: boolean }) {
  const grid: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr 54px 62px 48px", alignItems: "center", padding: "5px 2px" };
  const right: React.CSSProperties = { textAlign: "right" };
  const line = (key: string, name: string, req: number, have: number, bold: boolean) => {
    const short = Math.max(0, req - have);
    return (
      <div key={key} style={{ ...grid, fontSize: 11.5, fontWeight: bold ? 700 : 400, borderTop: bold ? "1.5px solid rgba(255,255,255,0.3)" : LINE }}>
        <div>{name}</div>
        <div style={{ ...right, color: bold ? "#fff" : MUTED }}>{num(req)}</div>
        <div style={right}>{num(have)}</div>
        <div style={{ ...right, fontWeight: 700, color: short ? "#F09595" : "#97C459" }}>{num(short)}</div>
      </div>
    );
  };
  return (
    <div>
      <div style={{ ...grid, fontSize: 9, color: MUTED, fontWeight: 700, letterSpacing: 0.4 }}>{head.map((t, i) => <div key={t} style={i ? right : undefined}>{t}</div>)}</div>
      {rows.map((r) => line(r.name, r.name, r.req, r.have, false))}
      {total && line("__total", "Total", rows.reduce((a, r) => a + r.req, 0), rows.reduce((a, r) => a + r.have, 0), true)}
    </div>
  );
}

function Visual({ siteId, siteName, month, summary, review, prev, innerRef }: {
  siteId: string; siteName: string; month: YM; summary: MonthSummary; review: MonthReview | null; prev: Prev; innerRef: React.Ref<HTMLDivElement>;
}) {
  const { logo, ratio, pending } = useCardLogo({ siteId });
  const short = Math.max(0, summary.full - summary.present);
  const incomplete = summary.pending + summary.missing;
  const diff = prev?.pct != null && summary.pct != null ? summary.pct - prev.pct : null;
  let h = 28, w = 0;
  if (logo && ratio) { h = Math.sqrt(1000 / ratio); w = h * ratio; if (w > 64) { w = 64; h = w / ratio; } if (h > 28) { h = 28; w = h * ratio; } }
  return (
    <div ref={innerRef} dir="ltr" data-logo-pending={pending ? "1" : undefined} style={{ width: 360, borderRadius: 16, overflow: "hidden", background: "linear-gradient(135deg,#0E1A2C 0%,#172339 55%,#1d2d47 100%)", color: "#fff", fontFamily: "'Segoe UI', system-ui, sans-serif", padding: "18px 20px 16px", textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>Eltizam Egypt</div>
          <div style={{ fontSize: 9, fontWeight: 500, color: "rgba(255,255,255,0.5)", letterSpacing: 0.5, marginTop: 2 }}>SECURITY MANAGEMENT</div>
        </div>
        <img src="/eltizam-logo-white.png" alt="" style={{ height: 42, width: 58, objectFit: "contain", display: "block" }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          {logo && ratio ? <img src={logo} alt="" style={{ width: Math.round(w), height: Math.round(h), objectFit: "contain", display: "block", flexShrink: 0 }} /> : null}
          <div style={{ fontSize: 15, fontWeight: 700, color: "#C4DA00" }}>{siteName}</div>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0 }}>
          <div style={{ background: "#C4DA00", color: "#11192B", fontSize: 10, fontWeight: 600, padding: "3px 10px", borderRadius: 20, display: "inline-block" }}>Monthly summary</div>
          <div style={{ fontSize: 10, color: "#fff", fontWeight: 600, marginTop: 4 }}>{MONTHS_EN[month.month - 1]} {month.year}</div>
        </div>
      </div>
      <div style={{ height: 1.5, borderRadius: 2, background: "linear-gradient(90deg,#42C8D3,#C4DA00)", marginBottom: 12 }} />

      {incomplete > 0 && (
        <div style={{ border: "1px solid #F5B547", color: "#F5B547", borderRadius: 8, padding: "6px 10px", fontSize: 10.5, fontWeight: 700, marginBottom: 12 }}>
          Not final: {[summary.pending ? `${summary.pending} shifts pending approval` : "", summary.missing ? `${summary.missing} shifts not recorded` : ""].filter(Boolean).join(" · ")}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 6 }}>
        {([["MONTHLY COVERAGE", summary.pct === null ? "—" : `${summary.pct}%`, toneOf(summary.pct ?? 0)], ["PRESENT", num(summary.present), "#fff"], ["SHORTAGE", num(short), short > 0 ? "#F09595" : "#97C459"]] as const).map(([l, v, c]) => (
          <div key={l} style={{ background: "rgba(255,255,255,0.05)", border: LINE, borderRadius: 10, padding: "8px 4px", textAlign: "center" }}>
            <div style={{ fontSize: 8, color: MUTED, fontWeight: 700, whiteSpace: "nowrap" }}>{l}</div>
            <div style={{ fontSize: 21, fontWeight: 800, color: c, marginTop: 3, lineHeight: 1.15 }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 10, color: MUTED, textAlign: "center", marginBottom: 12, minHeight: 14 }}>
        {diff === null ? "" : diff === 0 ? `Same coverage as ${prev!.label}` : `${diff > 0 ? "▲" : "▼"} ${Math.abs(diff)} pts vs ${prev!.label} (${prev!.pct}%)`}
      </div>

      <Bar>MANPOWER · FULL MONTH</Bar>
      <Table head={["ROLE", "REQ.", "PRESENT", "SHORT"]} rows={summary.roles.map((r) => ({ name: r.name, req: r.full, have: r.present }))} total />

      {summary.equipment.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <Bar>EQUIPMENT · FULL MONTH</Bar>
          <Table head={["ITEM", "REQ.", "AVAIL.", "SHORT"]} rows={summary.equipment.map((e) => ({ name: e.name, req: e.full, have: e.available }))} />
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <Bar>REQUIRED FOR THE MONTH</Bar>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 6 }}>
          {([["SHIFTS", num(summary.expected), "عدد شيفتات الشهر (نهاري وليلي)"], ["MAN-SHIFTS", num(summary.full), "عدد ورديات الأفراد المطلوبة"]] as const).map(([l, v, ar]) => (
            <div key={l} style={{ border: LINE, borderRadius: 8, padding: "7px 4px 6px", textAlign: "center" }}>
              <div style={{ fontSize: 8, color: MUTED, fontWeight: 700, whiteSpace: "nowrap" }}>{l}</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: "#fff", marginTop: 2, lineHeight: 1.2 }}>{v}</div>
              <div dir="rtl" style={{ fontSize: 9.5, fontWeight: 300, color: "rgba(255,255,255,0.62)", marginTop: 3 }}>{ar}</div>
            </div>
          ))}
        </div>
      </div>

      <div style={{ borderTop: LINE, marginTop: 12, paddingTop: 9, fontSize: 9.5, color: MUTED, lineHeight: 1.8 }}>
        {review
          ? <div style={{ color: "#97C459", fontWeight: 700 }}>Reviewed by <bdi>{review.reviewer ?? "Site Manager"}</bdi> · {new Date(review.at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</div>
          : <div>Site manager review pending</div>}
      </div>
    </div>
  );
}

export default function MonthSummaryCard({ siteId, month, summary, review, onClose }: {
  siteId: string; month: YM; summary: MonthSummary; review: MonthReview | null; onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [siteName, setSiteName] = useState("");
  const [prev, setPrev] = useState<Prev>(undefined);
  const [prevReady, setPrevReady] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    void createClient().from("sites").select("name, name_ar").eq("id", siteId).maybeSingle().then(({ data }) => { if (!off) setSiteName(String(data?.name || data?.name_ar || "")); });
    const d = new Date(month.year, month.month - 2, 1);
    void fetchMonthSummary(siteId, { year: d.getFullYear(), month: d.getMonth() + 1 })
      .then((s) => { if (!off && s.approved > 0) setPrev({ pct: s.pct, label: MONTHS_EN[d.getMonth()] }); })
      .catch(() => {})
      .finally(() => { if (!off) setPrevReady(true); });
    return () => { off = true; };
  }, [siteId, month.year, month.month]);

  useEffect(() => {
    setFile(null);
    if (!siteName || !prevReady) return;
    let off = false;
    const t = setTimeout(async () => {
      try {
        const el = ref.current;
        if (!el) return;
        try { await document.fonts?.ready; } catch {  }
        await waitForCardLogo(el);
        const html2canvas = (await import("html2canvas-pro")).default;
        const canvas = await html2canvas(el, { backgroundColor: null, scale: 2, useCORS: true });
        canvas.toBlob((b) => { if (!off && b) setFile(new File([b], `${siteName} - ${month.year}-${String(month.month).padStart(2, "0")}.png`, { type: "image/png" })); }, "image/png");
      } catch { if (!off) setError("تعذّر تجهيز الصورة"); }
    }, 350);
    return () => { off = true; clearTimeout(t); };
  }, [siteName, prevReady, review?.id, summary]); // eslint-disable-line react-hooks/exhaustive-deps

  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url; a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function share() {
    if (!file) return;
    if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
      try { await navigator.share({ files: [file] }); } catch (e) { if (!(e instanceof Error && e.name === "AbortError")) download(); }
    } else download();
  }

  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[170] flex items-center justify-center p-4" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="absolute inset-0 bg-black/70" />
      <div className="relative w-full max-w-[392px] max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} aria-label="إغلاق" className="self-start mb-2 w-10 h-10 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90 shrink-0"><X size={16} strokeWidth={2.5} /></button>
        <div className="flex-1 overflow-auto flex justify-center items-start rounded-2xl">
          {siteName ? <Visual siteId={siteId} siteName={siteName} month={month} summary={summary} review={review} prev={prev} innerRef={ref} /> : <div className="w-[360px] h-80 rounded-2xl bg-brand-900 animate-pulse" />}
        </div>
        <div className="shrink-0 flex gap-2 mt-3">
          <button onClick={share} disabled={!file} className="flex-1 h-12 rounded-2xl text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50" style={{ background: "#25D366" }}><Share2 size={16} />{file ? "إرسال واتساب" : "جارٍ التجهيز"}</button>
          <button onClick={download} disabled={!file} aria-label="تنزيل الصورة" className="h-12 px-5 rounded-2xl bg-white text-brand-900 text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"><Download size={16} />تنزيل</button>
        </div>
        {error && <p role="alert" className="mt-2 text-center text-[12px] font-bold text-red-300">{error}</p>}
      </div>
    </div>,
    document.body
  );
}
