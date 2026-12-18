"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { cloneStructureAndEquipment } from "@/lib/utils/siteClone";
import { Field,INPUT,BigButton,ErrorNote } from "./WizardBits";
import StructureEditor from "./StructureEditor";
import type { StepProps } from "./types";

export default function StepStructure({ supabase, site, ctx, readiness, refresh, goNext }: StepProps) {
  const [fromId, setFromId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  if (!site) return null;
  const hasContract = readiness.contractStatus !== "none";
  const empty = readiness.roleCount === 0 && readiness.equipmentCount === 0;

  async function copy() {
    if (!site || !fromId) return;
    setBusy(true); setError(""); setNotice("");
    const { data: ctr } = await supabase.from("contracts").select("id").eq("site_id", site.id).neq("status", "archived").order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!ctr) { setError("فعّل العقد أولًا"); setBusy(false); return; }
    const r = await cloneStructureAndEquipment(supabase, fromId, site.id, ctr.id as string);
    if (r.error) setError(r.error); else setNotice(r.copied > 0 ? `اتنسخ ${r.copied} عنصر — راجع الأعداد وعدّل ما يلزم.` : "الموقع المختار ما عندوش هيكل ولا معدات.");
    await refresh();
    setEditorKey((k) => k + 1);
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      {empty && hasContract && ctx.otherSites.length > 0 && (
        <div className="rounded-2xl border-2 border-dashed border-brand-sky p-4 space-y-3 bg-brand-sky-soft">
          <p className="text-sm font-black text-brand-900 flex items-center gap-2"><Copy size={16} /> اختصر الوقت: انسخ من موقع مشابه</p>
          <Field label="">
            <select value={fromId} onChange={(e) => setFromId(e.target.value)} className={INPUT}>
              <option value="">اختر موقعًا...</option>
              {ctx.otherSites.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
            </select>
          </Field>
          <BigButton onClick={copy} disabled={!fromId || busy}>{busy ? "جاري النسخ..." : "انسخ الهيكل والمعدات"}</BigButton>
          {notice && <p className="text-sm bg-emerald-50 text-emerald-700 rounded-xl px-4 py-2.5 font-medium">{notice}</p>}
          <ErrorNote text={error} />
        </div>
      )}
      <StructureEditor key={editorKey} supabase={supabase} siteId={site.id} onChanged={refresh} />
      <BigButton onClick={goNext}>التالي</BigButton>
    </div>
  );
}
