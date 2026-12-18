"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Images,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchSiteAttendanceCard } from "@/lib/utils/fetchSiteAttendanceCard";
import AttendanceCardVisual from "./AttendanceCardVisual";
import type { ExportData } from "@/lib/utils/attendanceExport";

type Shot = { name: string; blob: Blob };

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
async function buildZip(files: Shot[]): Promise<Blob> {
  const enc = new TextEncoder();
  const parts: BlobPart[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer());
    const name = enc.encode(f.name);
    const crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    const entry = new Uint8Array(46 + name.length);
    entry.set(new Uint8Array(ch.buffer), 0);
    entry.set(name, 46);
    central.push(entry);
    offset += 30 + name.length + data.length;
  }
  const centralSize = central.reduce((s, e) => s + e.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central.map((e) => e as BlobPart), end.buffer], { type: "application/zip" });
}

async function shootCard(data: ExportData): Promise<Blob | null> {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-99999px;top:0;width:380px;pointer-events:none";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(<AttendanceCardVisual data={data} />));
    try { await document.fonts?.ready; } catch {  }
    await new Promise((r) => setTimeout(r, 250));
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(host.firstElementChild as HTMLElement, { backgroundColor: null, scale: 2, useCORS: true });
    return await new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), "image/png", 1));
  } finally {
    root.unmount();
    host.remove();
  }
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function MonthCardsExport({
  siteId, siteName, monthDate,
}: {
  siteId: string;
  siteName: string;
  monthDate: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [error, setError] = useState("");
  const desk = false;

  const monthKey = monthDate.slice(0, 7);
  const monthTitle = (() => {
    const [y, m] = monthKey.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });
  })();

  async function generate() {
    setBusy(true);
    setError("");
    setShots(null);
    try {
      const supabase = createClient();
      const [y, m] = monthKey.split("-").map(Number);
      const last = new Date(y, m, 0).getDate();
      const { data, error: qErr } = await supabase
        .from("attendance")
        .select("operational_date, shifts(code)")
        .eq("site_id", siteId)
        .eq("status", "approved")
        .gte("operational_date", `${monthKey}-01`)
        .lte("operational_date", `${monthKey}-${String(last).padStart(2, "0")}`)
        .order("operational_date");
      if (qErr) throw new Error("تعذّر جلب أيام الشهر");
      const rows = ((data ?? []) as unknown as { operational_date: string; shifts: { code: string } | null }[])
        .map((r) => ({ date: r.operational_date, shift: (r.shifts?.code === "SHF-NIGHT" ? "night" : "day") as "day" | "night" }));
      if (rows.length === 0) {
        setError("مفيش كروت تمام معتمدة في الشهر ده");
        return;
      }
      setProgress({ done: 0, total: rows.length });
      const out: Shot[] = [];
      for (const r of rows) {
        const { card } = await fetchSiteAttendanceCard(siteId, siteName, r.shift, r.date);
        const blob = await shootCard(card);
        if (blob) out.push({ name: `${r.date}-${r.shift === "night" ? "night" : "day"}.png`, blob });
        setProgress((p) => ({ ...p, done: p.done + 1 }));
      }
      if (out.length === 0) throw new Error("تعذّر تجهيز الصور — جرّب تاني");
      setShots(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : "حصلت مشكلة — جرّب تاني");
    } finally {
      setBusy(false);
    }
  }

  async function shareAll() {
    if (!shots) return;
    const files = shots.map((s) => new File([s.blob], s.name, { type: "image/png" }));
    try {
      if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files }))) {
        await navigator.share({ files, title: `كروت تمام ${siteName} — ${monthTitle}` });
        return;
      }
      setError("المتصفح ده مش بيدعم مشاركة كذا صورة — استخدم تنزيل ZIP");
    } catch (e) {
      if (e instanceof Error && e.name === "AbortError") return;
      setError("تعذّرت المشاركة — استخدم تنزيل ZIP");
    }
  }

  async function downloadZip() {
    if (!shots) return;
    const zip = await buildZip(shots);
    saveBlob(zip, desk ? `${siteName} - attendance-cards-${monthKey}.zip` : `attendance-cards-${monthKey}.zip`);
  }

  function close() {
    if (busy) return;
    setOpen(false);
    setShots(null);
    setError("");
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        disabled={desk && !siteId}
        className={desk
          ? "h-9 px-4 rounded-xl border border-gray-200 bg-white text-brand-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 hover:bg-gray-50 disabled:opacity-40"
          : "flex flex-col items-center gap-0.5"}
        aria-label="حفظ كروت الشهر كلها"
      >
        <Images size={desk ? 14 : 20} className="text-brand-900" />
        {desk ? "كروت الشهر" : <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">كل الشهر</span>}
      </button>

      {open && createPortal(
        <div dir="rtl" className={`fixed inset-0 bg-black/60 flex justify-center ${desk ? "z-[160] items-center p-6" : "z-[70] items-end sm:items-center"}`} onClick={close}>
          <div
            className={`bg-white w-full max-w-md max-h-[88vh] flex flex-col ${desk ? "rounded-2xl shadow-2xl" : "rounded-t-3xl sm:rounded-3xl"}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
              <div>
                <p className="text-sm font-bold text-brand-900">كروت التمام — {monthTitle}</p>
                <p className="text-[11px] text-gray-500">{siteName}</p>
              </div>
              <button
                onClick={close}
                disabled={busy}
                aria-label="إغلاق"
                className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center disabled:opacity-40"
              >
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
              {!busy && !shots && (
                <p className="text-xs text-gray-600 leading-relaxed">
                  هتتجهّز صورة لكل كارت تمام معتمد في الشهر (نهاري وليلي) بنفس شكل كارت الواتساب، وبعدها تحفظها على جهازك مرة واحدة.
                </p>
              )}
              {busy && (
                <div className="space-y-2">
                  <p className="text-xs text-gray-700">جارٍ تجهيز الكروت… {progress.done} / {progress.total}</p>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, background: "linear-gradient(to left,#7EC6EE,#CEDA51)" }}
                    />
                  </div>
                  <p className="text-[11px] text-gray-400">سيب الشاشة مفتوحة لحد ما تخلص.</p>
                </div>
              )}
              {shots && (
                <p className="text-xs font-semibold text-emerald-700">✓ اتجهّز {shots.length} كارت</p>
              )}
              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>

            <div
              className="shrink-0 px-5 pt-2 flex gap-2"
              style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
            >
              {!shots ? (
                <button
                  onClick={generate}
                  disabled={busy}
                  className="flex-1 py-3 rounded-2xl text-sm font-bold bg-brand-900 text-white disabled:opacity-50"
                >
                  {busy ? "جارٍ التجهيز…" : "تجهيز الكروت"}
                </button>
              ) : (
                <>
                  <button
                    onClick={downloadZip}
                    className={`flex-1 py-3 rounded-2xl text-sm ${desk ? "font-bold bg-brand-900 text-white" : "font-semibold border border-gray-300 text-gray-700"}`}
                  >
                    تنزيل ZIP
                  </button>
                  {!desk && (
                    <button
                      onClick={shareAll}
                      className="flex-[1.4] py-3 rounded-2xl text-sm font-bold text-white"
                      style={{ background: "#25D366" }}
                    >
                      حفظ الصور / مشاركة
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
