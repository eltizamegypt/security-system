"use client";

import { useState } from "react";
import { Copy,Radar } from "lucide-react";
import ReportSheetsManager from "@/components/foundation/ReportSheetsManager";
import { cloneReportSheets } from "@/lib/utils/siteClone";
import { Field,INPUT,BigButton,ErrorNote } from "./WizardBits";
import type { StepProps } from "./types";

export default function StepReports({ supabase, site, ctx, readiness, refresh, goNext }: StepProps) {
  const [fromId, setFromId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [managerKey, setManagerKey] = useState(0);
  const [monitor, setMonitor] = useState(site?.monitor_events ?? true);
  if (!site) return null;

  async function toggleMonitor() {
    if (!site) return;
    const next = !monitor;
    setMonitor(next);
    const { error: e } = await supabase.from("sites").update({ monitor_events: next }).eq("id", site.id);
    if (e) { setMonitor(!next); setError(e.message); } else await refresh();
  }

  async function copy() {
    if (!site || !fromId) return;
    setBusy(true); setError(""); setNotice("");
    const r = await cloneReportSheets(supabase, fromId, site.id);
    if (r.error) setError(r.error); else setNotice(r.copied > 0 ? `اتنسخ ${r.copied} شيت.` : "الموقع المختار ما عندوش شيتات.");
    await refresh();
    setManagerKey((k) => k + 1);
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border-2 border-gray-100 p-4 flex items-center gap-3">
        <span className="w-10 h-10 rounded-xl bg-brand-50 text-brand-500 flex items-center justify-center shrink-0"><Radar size={18} /></span>
        <div className="flex-1">
          <p className="text-sm font-black text-brand-900">مراقبة تسجيل الأحداث</p>
          <p className="text-[11px] text-gray-500 mt-0.5">تنبيه مدير الموقع والإدارة العليا لو الموقع توقف عن تسجيل الأحداث. اقفلها للمواقع التي لم تبدأ التشغيل بعد.</p>
        </div>
        <button
          type="button" onClick={toggleMonitor} role="switch" aria-checked={monitor} aria-label="مراقبة تسجيل الأحداث"
          className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${monitor ? "bg-emerald-500" : "bg-gray-300"}`}
        >
          <span className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${monitor ? "left-0.5" : "left-[22px]"}`} />
        </button>
      </div>
      {readiness.sheetCount === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-brand-sky p-4 space-y-3 bg-brand-sky-soft">
          <p className="text-sm font-black text-brand-900 flex items-center gap-2"><Copy size={16} /> انسخ الشيتات من موقع مشابه</p>
          <Field label="">
            <select value={fromId} onChange={(e) => setFromId(e.target.value)} className={INPUT}>
              <option value="">اختر موقعًا...</option>
              {ctx.otherSites.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
            </select>
          </Field>
          <BigButton onClick={copy} disabled={!fromId || busy}>{busy ? "جاري النسخ..." : "انسخ الشيتات"}</BigButton>
          {notice && <p className="text-sm bg-emerald-50 text-emerald-700 rounded-xl px-4 py-2.5 font-medium">{notice}</p>}
          <ErrorNote text={error} />
        </div>
      )}
      <ReportSheetsManager key={managerKey} siteId={site.id} siteName={site.name_ar} />
      <BigButton onClick={async () => { await refresh(); goNext(); }}>التالي</BigButton>
    </div>
  );
}
