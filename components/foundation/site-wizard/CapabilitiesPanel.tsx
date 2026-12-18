"use client";

import { useCallback,useEffect,useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Loader2,Lock } from "lucide-react";
import { CAPABILITY_CATALOG,fetchUserCapabilityRows,capStateFor,setUserCapabilityState,type CapState } from "@/lib/utils/capabilities";

type Row = { key: string; siteId: string | null };
const STATES: { value: CapState; label: string }[] = [
  { value: "off", label: "مقفول" },
  { value: "site", label: "الموقع ده" },
  { value: "global", label: "كل المواقع" },
];

export default function CapabilitiesPanel({ supabase, userId, siteId }: { supabase: SupabaseClient; userId: string; siteId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const reload = useCallback(async () => {
    setRows(await fetchUserCapabilityRows(supabase, userId));
    setLoading(false);
  }, [supabase, userId]);
  useEffect(() => { reload(); }, [reload]);

  async function apply(key: string, next: CapState) {
    setBusy(key); setErr("");
    setRows((prev) => {
      const rest = prev.filter((r) => r.key !== key || (r.siteId !== null && r.siteId !== siteId));
      if (next === "global") return [...rest, { key, siteId: null }];
      if (next === "site") return [...rest, { key, siteId }];
      return rest;
    });
    const { data: { user } } = await supabase.auth.getUser();
    const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    const { error } = await setUserCapabilityState(supabase, userId, key, next, siteId, me?.id);
    if (error) { setErr(error); await reload(); }
    setBusy(null);
  }

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="animate-spin text-gray-400" /></div>;
  return (
    <div className="space-y-4 pt-2">
      {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{err}</p>}
      {CAPABILITY_CATALOG.map((g) => (
        <div key={g.module}>
          <p className="text-xs font-bold text-gray-500 mb-2">▸ {g.label}</p>
          <div className="space-y-2">
            {g.caps.map((c) => {
              const state = capStateFor(rows, c.key, siteId);
              return (
                <div key={c.key} className={`px-3 py-2 rounded-xl border ${state === "off" ? "bg-white border-gray-200" : "bg-emerald-50 border-emerald-200"} ${busy === c.key ? "opacity-50 pointer-events-none" : ""}`}>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[13px] text-gray-800 flex-1">{c.label}</span>
                    {c.protected && <span title="فعل محمي — مطبّق في سياسات قاعدة البيانات كمان" className="flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded"><Lock size={10} /> DB</span>}
                  </div>
                  <div className="flex gap-1">
                    {STATES.map((s) => (
                      <button key={s.value} onClick={() => state !== s.value && apply(c.key, s.value)}
                        className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg ${state === s.value ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-500"}`}>{s.label}</button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
