"use client";

import { useCallback,useEffect,useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { KeyRound,Plus } from "lucide-react";
import { fetchAllOperators,createOperator,updateOperator,type SiteOperator,type OperatorRole } from "@/lib/utils/siteOperators";
import { ErrorNote,INPUT } from "./WizardBits";

export default function OperatorsPanel({ supabase, siteId, onChanged }: { supabase: SupabaseClient; siteId: string; onChanged: () => void }) {
  const [list, setList] = useState<SiteOperator[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<OperatorRole>("supervisor");
  const [pin, setPin] = useState("1234");
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetVal, setResetVal] = useState("");

  const load = useCallback(async () => {
    setList(await fetchAllOperators(supabase, siteId));
    setLoading(false);
  }, [supabase, siteId]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    if (!name.trim()) { setError("اكتب الاسم"); return; }
    if (!/^[0-9]{4}$/.test(pin)) { setError("الرقم السري لازم يكون 4 أرقام"); return; }
    setSaving(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    const { error: e } = await createOperator(supabase, siteId, name, role, pin, me?.id ?? null);
    setSaving(false);
    if (e) { setError(e); return; }
    setName(""); setPin("1234"); setRole("supervisor");
    await load(); onChanged();
  }
  async function patch(id: string, p: Partial<{ active: boolean; role: OperatorRole }>) {
    setSaving(true);
    await updateOperator(supabase, id, p);
    setSaving(false);
    await load(); onChanged();
  }
  async function saveNewPin(id: string) {
    if (!/^[0-9]{4}$/.test(resetVal)) { setError("الرقم السري لازم يكون 4 أرقام"); return; }
    setSaving(true);
    await updateOperator(supabase, id, { pin: resetVal });
    setSaving(false); setResetFor(null); setResetVal(""); setError("");
  }

  const roleLabel = (r: OperatorRole) => (r === "manager" ? "مدير تشغيل" : "مشرف");

  return (
    <div className="space-y-3">
      {loading ? <p className="text-center text-xs text-gray-400 py-3">جاري التحميل...</p> : list.length === 0 ? (
        <p className="text-xs text-gray-400 text-center py-2">لا يوجد أفراد بعد.</p>
      ) : (
        <div className="space-y-2">
          {list.map((o) => (
            <div key={o.id} className={`rounded-xl px-3 py-2.5 ${o.active ? "bg-gray-50" : "bg-gray-50 opacity-50"}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-brand-900">{o.full_name}</p>
                <button onClick={() => patch(o.id, { active: !o.active })} disabled={saving}
                  className={`text-[11px] px-2 py-0.5 rounded-full ${o.active ? "text-red-500" : "text-emerald-600"}`}>{o.active ? "إيقاف" : "تفعيل"}</button>
              </div>
              <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                {(["supervisor", "manager"] as OperatorRole[]).map((r) => (
                  <button key={r} onClick={() => patch(o.id, { role: r })} disabled={saving}
                    className={`text-[11px] px-2 py-1 rounded-lg ${o.role === r ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-500"}`}>{roleLabel(r)}</button>
                ))}
                <button onClick={() => { setResetFor(resetFor === o.id ? null : o.id); setResetVal(""); }}
                  className="text-[11px] px-2 py-1 rounded-lg text-gray-500 bg-white border border-gray-200 flex items-center gap-1"><KeyRound size={11} /> تغيير PIN</button>
              </div>
              {resetFor === o.id && (
                <div className="flex gap-2 mt-2">
                  <input value={resetVal} onChange={(e) => setResetVal(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="PIN جديد" inputMode="numeric" className={INPUT + " tracking-widest text-center"} />
                  <button onClick={() => saveNewPin(o.id)} disabled={saving} className="shrink-0 px-4 rounded-2xl bg-brand-900 text-white text-sm font-bold">حفظ</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border-2 border-dashed border-gray-200 p-3 space-y-2">
        <p className="text-[11px] font-bold text-gray-500">إضافة فرد</p>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="الاسم الكامل" className={INPUT} />
        <div className="flex gap-2 items-center">
          {(["supervisor", "manager"] as OperatorRole[]).map((r) => (
            <button key={r} onClick={() => setRole(r)}
              className={`text-xs px-3 py-2 rounded-xl font-bold ${role === r ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-500"}`}>{roleLabel(r)}</button>
          ))}
          <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="PIN" inputMode="numeric" className={INPUT + " tracking-widest text-center"} />
        </div>
        <button onClick={add} disabled={saving} className="w-full flex items-center justify-center gap-1.5 bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50"><Plus size={15} /> إضافة</button>
        <p className="text-[10px] text-gray-400">الرقم السري المبدئي 1234 — يغيّره الفرد بنفسه بعد الدخول.</p>
      </div>
      <ErrorNote text={error} />
    </div>
  );
}
