"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X,Plus,Loader2,Trash2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import CapChecklist from "@/components/foundation/access/CapChecklist";
import { createPackage,deletePackage,setPackageCaps,updatePackage,type Pkg } from "@/lib/utils/accessCenter";

const AUD_AR: Record<string, string> = {
  operating_company: "شركة التشغيل", site_manager: "مدير الموقع", top_management: "الإدارة العليا", developer: "المطوّر", any: "الجميع",
};

function Editor({ supabase, pkg, onClose, onChanged }: { supabase: SupabaseClient; pkg: Pkg; onClose: () => void; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(pkg.name);
  const [desc, setDesc] = useState(pkg.description);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  async function run(label: string, fn: () => Promise<{ error: string | null }>) {
    setBusy(label); setErr("");
    const { error } = await fn();
    if (error) setErr(error);
    await onChanged();
    setBusy(null);
    return !error;
  }
  const toggle = (k: string) => {
    const next = new Set(pkg.caps);
    if (next.has(k)) next.delete(k); else next.add(k);
    run(k, () => setPackageCaps(supabase, pkg.id, Array.from(next)));
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose} dir="rtl">
      <div className="bg-gray-50 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 px-4 pt-4 pb-3 shrink-0">
          <h2 className="flex-1 text-base font-bold text-brand-900">تعديل الحزمة</h2>
          {busy && <Loader2 size={16} className="animate-spin text-gray-400" />}
          <button onClick={onClose} className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center" aria-label="إغلاق">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
          {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>}
          <div className="space-y-2">
            <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => (name !== pkg.name || desc !== pkg.description) && run("meta", () => updatePackage(supabase, pkg.id, name, desc))}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white" placeholder="اسم الحزمة" />
            <input value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => (name !== pkg.name || desc !== pkg.description) && run("meta", () => updatePackage(supabase, pkg.id, name, desc))}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-[13px] bg-white" placeholder="وصف مختصر (اختياري)" />
          </div>
          {pkg.members > 0 && (
            <p className="text-[11.5px] text-amber-800 bg-amber-50 rounded-xl px-3 py-2">أي تعديل هنا يسري فورًا على {pkg.members} شخص يستخدمون هذه الحزمة.</p>
          )}
          <CapChecklist busyKey={busy} isOn={(k) => pkg.caps.has(k)} onToggle={toggle} />
          {!pkg.isSystem && (
            <button
              onClick={async () => {
                if (!window.confirm(`حذف حزمة «${pkg.name}»؟`)) return;
                if (await run("del", () => deletePackage(supabase, pkg.id))) onClose();
              }}
              className="w-full flex items-center justify-center gap-1.5 text-[12px] font-bold text-red-600 bg-white border border-red-100 rounded-xl py-2.5"
            >
              <Trash2 size={14} /> حذف الحزمة
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function PackagesTab({ supabase, packages, onChanged }: { supabase: SupabaseClient; packages: Pkg[]; onChanged: () => Promise<void> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [err, setErr] = useState("");
  const open = packages.find((p) => p.id === openId);

  async function create() {
    const name = window.prompt("اسم الحزمة الجديدة")?.trim();
    if (!name) return;
    setCreating(true); setErr("");
    const { id, error } = await createPackage(supabase, name, "", "any", null);
    if (error) setErr(error);
    await onChanged();
    setCreating(false);
    if (id) setOpenId(id);
  }

  return (
    <div>
      {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{err}</p>}
      <div className="space-y-2">
        {packages.map((p) => (
          <button key={p.id} onClick={() => setOpenId(p.id)} className="w-full text-right bg-white border border-gray-100 rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-brand-900 transition-colors">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-brand-900">{p.name}</p>
              <p className="text-[11px] text-gray-500 truncate">{AUD_AR[p.audience] ?? p.audience} · {p.caps.size} صلاحية{p.description ? ` · ${p.description}` : ""}</p>
            </div>
            <span className="text-[11px] font-bold text-gray-500 bg-gray-100 rounded-full px-2.5 py-1">{p.members} شخص</span>
          </button>
        ))}
      </div>
      <button onClick={create} disabled={creating} className="mt-3 w-full flex items-center justify-center gap-1.5 text-[13px] font-bold text-white bg-brand-900 rounded-2xl py-3 disabled:opacity-50">
        {creating ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} حزمة جديدة
      </button>
      {open && <Editor key={open.id} supabase={supabase} pkg={open} onClose={() => setOpenId(null)} onChanged={onChanged} />}
    </div>
  );
}
