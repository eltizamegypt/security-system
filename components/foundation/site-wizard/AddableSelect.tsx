"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { INPUT } from "./WizardBits";

export default function AddableSelect({
  value, onChange, options, placeholder, addLabel, addPlaceholder, onAdd,
}: {
  value: string; onChange: (id: string) => void;
  options: { id: string; name: string }[];
  placeholder: string; addLabel: string; addPlaceholder: string;
  onAdd: (name: string) => Promise<{ id: string } | { error: string }>;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit() {
    const name = (adding ?? "").trim();
    if (!name) return;
    if (options.some((o) => o.name.trim().toLowerCase() === name.toLowerCase())) { setErr("موجود بالفعل في القائمة — اخترته من الأعلى"); return; }
    setBusy(true); setErr("");
    const r = await onAdd(name);
    setBusy(false);
    if ("error" in r) { setErr(r.error); return; }
    onChange(r.id); setAdding(null);
  }

  return (
    <div>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      {adding === null ? (
        <button type="button" onClick={() => setAdding("")} className="mt-2 text-xs font-bold text-brand-sky-dark flex items-center gap-1">
          <Plus size={14} /> {addLabel}
        </button>
      ) : (
        <div className="mt-2 space-y-1.5">
          <div className="flex gap-2">
            <input value={adding} onChange={(e) => { setAdding(e.target.value); setErr(""); }} className={INPUT} placeholder={addPlaceholder} autoFocus
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
            <button type="button" onClick={submit} disabled={busy} className="shrink-0 px-4 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-50">{busy ? "..." : "إضافة"}</button>
            <button type="button" onClick={() => { setAdding(null); setErr(""); }} aria-label="إلغاء" className="shrink-0 w-10 rounded-full bg-red-500 text-white text-base font-bold self-center h-10">×</button>
          </div>
          {err && <p className="text-xs text-red-600">{err}</p>}
        </div>
      )}
    </div>
  );
}
