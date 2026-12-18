"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X,Loader2,Info } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import CapChecklist from "@/components/foundation/access/CapChecklist";
import { nextEffect,overrideState,setOverride,setPackage,type Person,type Pkg } from "@/lib/utils/accessCenter";

export default function PersonSheet({
  supabase, person, packages, onClose, onChanged,
}: {
  supabase: SupabaseClient;
  person: Person;
  packages: Pkg[];
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const pkg = packages.find((p) => p.id === person.packageId);
  const options = packages.filter((p) => p.audience === "any" || p.audience === person.audience);
  const isOperator = person.type === "operator";
  const needsPackage = isOperator && !person.packageId;

  async function run(label: string, fn: () => Promise<{ error: string | null }>) {
    setBusy(label); setErr("");
    const { error } = await fn();
    if (error) setErr(error);
    await onChanged();
    setBusy(null);
  }

  function pickPackage(p: Pkg | null) {
    if (p?.id === person.packageId) return;
    if (p && person.packageId === null && person.type === "user" && (person.keys.size > 0 || person.siteScopedKeys.size > 0)) {
      if (!window.confirm(`تطبيق حزمة «${p.name}» سيستبدل الصلاحيات الحالية لهذا الحساب بصلاحيات الحزمة. هل تريد المتابعة؟`)) return;
    }
    if (!p && !window.confirm("إزالة الحزمة؟ تبقى الصلاحيات الحالية كما هي ولا تتحدّث تلقائيًا بعد ذلك.")) return;
    run("pkg", () => setPackage(supabase, person.type, person.id, p?.id ?? null));
  }

  const body = (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose} dir="rtl">
      <div className="bg-gray-50 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 px-4 pt-4 pb-3 shrink-0">
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-brand-900 truncate">{person.name}</h2>
            <p className="text-[11px] text-gray-500">
              {person.subtitle}{person.siteName ? ` · ${person.siteName}` : ""}
            </p>
          </div>
          {busy && <Loader2 size={16} className="animate-spin text-gray-400 mt-1" />}
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center shrink-0" aria-label="إغلاق">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
          {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>}

          {person.sharedAccount && (
            <p className="flex gap-2 text-[11.5px] text-gray-600 bg-white border border-gray-100 rounded-xl px-3 py-2.5 leading-relaxed">
              <Info size={14} className="shrink-0 mt-0.5 text-gray-400" />
              هذا حساب مشترك لموقع فيه أفراد. حدّد صلاحيات كل فرد من بطاقته؛ ويُحسب سقف الحساب تلقائيًا من صلاحيات أفراده.
            </p>
          )}

          <section>
            <h3 className="text-[11px] font-bold text-gray-500 mb-1.5">الحزمة</h3>
            <div className="flex flex-wrap gap-1.5">
              {options.map((p) => (
                <button
                  key={p.id}
                  disabled={!!busy}
                  onClick={() => pickPackage(p)}
                  className={`text-[12px] font-bold px-3 py-1.5 rounded-full border transition-colors disabled:opacity-50 ${
                    p.id === person.packageId ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-600 border-gray-200 hover:border-brand-900"
                  }`}
                >
                  {p.name}
                </button>
              ))}
              {person.packageId && (
                <button disabled={!!busy} onClick={() => pickPackage(null)} className="text-[12px] px-3 py-1.5 rounded-full text-gray-400 hover:text-gray-600">
                  إزالة الحزمة
                </button>
              )}
            </div>
            <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
              {pkg ? pkg.description || "تُطبَّق صلاحيات الحزمة، ويمكنك تعديل أي صلاحية لهذا الشخص وحده."
                : isOperator ? "هذا الفرد غير مقيّد بحزمة، فيرث كل ما يملكه حساب الموقع. اختر حزمة لتقييد صلاحياته."
                : "هذا الحساب بإعدادات قديمة. اختر حزمة لتوحيد صلاحياته، أو عدّل الصلاحيات مباشرة بالأسفل."}
            </p>
          </section>

          {person.siteScopedKeys.size > 0 && (
            <p className="text-[11.5px] text-amber-800 bg-amber-50 rounded-xl px-3 py-2 leading-relaxed">
              لهذا الحساب {person.siteScopedKeys.size} صلاحية مخصّصة لمواقع بعينها (إعداد قديم). تفعيل أي منها هنا يجعلها سارية على كل مواقعه.
            </p>
          )}

          {needsPackage ? null : (
            <section>
              <h3 className="text-[11px] font-bold text-gray-500 mb-1.5">الصلاحيات</h3>
              <CapChecklist
                busyKey={busy}
                isOn={(k) => person.keys.has(k)}
                note={(k) => (person.siteScopedKeys.has(k) ? "مواقع محددة" : overrideState(person, k) ? "مخصّص" : null)}
                onToggle={(k) => run(k, () => setOverride(supabase, person.type, person.id, k, nextEffect(person, pkg, k)))}
              />
            </section>
          )}
        </div>
      </div>
    </div>
  );
  return typeof document === "undefined" ? null : createPortal(body, document.body);
}
