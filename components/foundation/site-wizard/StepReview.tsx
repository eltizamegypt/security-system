"use client";

import { useState } from "react";
import { Check,Circle,PartyPopper } from "lucide-react";
import { deleteSiteIfEmpty } from "@/lib/utils/siteClone";
import { stepDone,type WizardStepKey } from "@/lib/utils/siteReadiness";
import { BigButton,ErrorNote } from "./WizardBits";
import type { StepProps } from "./types";

export const STEP_DEFS: { key: WizardStepKey; title: string; short: string; required: boolean }[] = [
  { key: "basics", title: "البيانات الأساسية", short: "الأساسية", required: true },
  { key: "contract", title: "العقد", short: "العقد", required: true },
  { key: "structure", title: "الهيكل والمعدات", short: "الهيكل", required: true },
  { key: "team", title: "الفريق", short: "الفريق", required: true },
  { key: "place", title: "المكان", short: "المكان", required: false },
  { key: "reports", title: "التقارير", short: "التقارير", required: true },
  { key: "review", title: "المراجعة", short: "إنهاء", required: false },
];

export default function StepReview(
  { supabase, site, readiness, onJump, onFinish, onChanged }:
  StepProps & { onJump: (i: number) => void; onFinish: () => void; onChanged: () => void },
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!site) return null;
  const checks = STEP_DEFS.slice(0, 6).map((s, i) => ({ ...s, i, done: stepDone(s.key, readiness) }));
  const missingRequired = checks.filter((c) => c.required && !c.done);
  const allGood = missingRequired.length === 0;

  async function toggleArchive() {
    if (!site) return;
    setBusy(true);
    await supabase.from("sites").update({ status: site.status === "active" ? "archived" : "active" }).eq("id", site.id);
    setBusy(false); onChanged();
  }
  async function remove() {
    if (!site) return;
    if (!confirm(`حذف «${site.name_ar}» نهائيًا؟ مسموح فقط لموقع لم يُسجَّل عليه أي تشغيل.`)) return;
    setBusy(true); setError("");
    const r = await deleteSiteIfEmpty(supabase, site.id);
    setBusy(false);
    if (r.error) setError(r.error); else onFinish();
  }

  return (
    <div className="space-y-5">
      {allGood && (
        <div className="rounded-3xl bg-brand-lime px-5 py-5 text-brand-900 text-center">
          <PartyPopper size={34} className="mx-auto mb-2" />
          <p className="text-lg font-black">الموقع جاهز للتشغيل</p>
          <p className="text-xs mt-1 opacity-70">كل المراحل المطلوبة اكتملت</p>
        </div>
      )}
      <div className="space-y-2">
        {checks.map((c) => (
          <button key={c.key} onClick={() => onJump(c.i)} className="w-full flex items-center gap-3 rounded-2xl bg-gray-50 px-4 py-3 text-right active:scale-[0.98]">
            <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${c.done ? "bg-brand-lime text-brand-900" : "bg-white border-2 border-gray-200 text-gray-300"}`}>
              {c.done ? <Check size={16} strokeWidth={3} /> : <Circle size={10} />}
            </span>
            <span className="flex-1 text-sm font-bold text-brand-900">{c.title}</span>
            <span className={`text-xs ${c.done ? "text-emerald-600" : c.required ? "text-amber-600 font-bold" : "text-gray-400"}`}>
              {c.done ? "اكتمل" : c.required ? "ناقص — اضغط للإكمال" : "اختياري"}
            </span>
          </button>
        ))}
      </div>
      <BigButton onClick={onFinish}>{allGood ? "إنهاء 🎉" : "حفظ والخروج (أكمل لاحقًا)"}</BigButton>

      <div className="border-t border-gray-100 pt-4 space-y-2">
        <p className="text-xs font-bold text-gray-400">أدوات</p>
        <BigButton variant="ghost" onClick={toggleArchive} disabled={busy}>{site.status === "active" ? "أرشفة الموقع" : "استعادة الموقع"}</BigButton>
        <BigButton variant="danger" onClick={remove} disabled={busy}>حذف الموقع</BigButton>
        <ErrorNote text={error} />
      </div>
    </div>
  );
}
