"use client";

import { useEffect,useState,useCallback } from "react";
import { Plus,Settings2 } from "lucide-react";
import { Field,INPUT,BigButton,ErrorNote,Section } from "./WizardBits";
import OperatorsPanel from "./OperatorsPanel";
import CapabilitiesPanel from "./CapabilitiesPanel";
import type { StepProps,WAssignment } from "./types";

export default function StepTeam({ supabase, site, ctx, refresh, goNext }: StepProps) {
  const [assignments, setAssignments] = useState<WAssignment[]>([]);
  const [addUserId, setAddUserId] = useState("");
  const [tier, setTier] = useState("supervisor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [capsFor, setCapsFor] = useState<string | null>(null);
  const [contacts, setContacts] = useState({ primary: "", backup: "" });
  const [nu, setNu] = useState<null | { ar: string; en: string; email: string; pw: string; role: "site_manager" | "operating_company"; tier: string }>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (!site) return;
    const { data } = await supabase.from("user_site_assignments").select("id, site_id, user_id, opc_tier").eq("site_id", site.id).eq("status", "active");
    setAssignments((data as WAssignment[]) ?? []);
    const { data: s } = await supabase.from("sites").select("primary_site_manager, backup_site_manager").eq("id", site.id).maybeSingle();
    setContacts({ primary: (s?.primary_site_manager as string | null) ?? "", backup: (s?.backup_site_manager as string | null) ?? "" });
  }, [site?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);
  if (!site) return null;

  const userOf = (id: string) => ctx.users.find((u) => u.id === id);
  const nameOf = (id: string) => userOf(id)?.full_name_ar || userOf(id)?.full_name || "—";
  const candidates = ctx.users.filter((u) => (u.access_role === "site_manager" || u.access_role === "operating_company") && !assignments.some((a) => a.user_id === u.id));
  const picked = userOf(addUserId);

  async function add() {
    if (!site || !addUserId) return;
    setBusy(true); setError("");
    const { error: err } = await supabase.from("user_site_assignments").insert({
      site_id: site.id, user_id: addUserId, status: "active",
      opc_tier: picked?.access_role === "operating_company" ? tier : null,
    });
    if (err) setError(err.message);
    setAddUserId(""); setTier("supervisor");
    await load(); await refresh(); setBusy(false);
  }
  async function createUser() {
    if (!site || !nu) return;
    if (!nu.ar.trim() || !nu.email.trim() || !nu.pw.trim()) { setError("الاسم والبريد وكلمة المرور مطلوبة"); return; }
    setCreating(true); setError("");
    const res = await fetch("/api/admin/users", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name_ar: nu.ar.trim(), full_name: nu.en.trim() || nu.ar.trim(),
        email: nu.email.trim(), password: nu.pw, access_role: nu.role, job_title: null,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.user?.id) { setError(json.error ?? "تعذّر إنشاء المستخدم"); setCreating(false); return; }
    const { error: aErr } = await supabase.from("user_site_assignments").insert({
      site_id: site.id, user_id: json.user.id, status: "active",
      opc_tier: nu.role === "operating_company" ? nu.tier : null,
    });
    if (aErr) setError(aErr.message);
    setNu(null); setCreating(false);
    await load(); await refresh();
  }
  async function remove(id: string) {
    setBusy(true);
    await supabase.from("user_site_assignments").update({ status: "inactive" }).eq("id", id);
    await load(); await refresh(); setBusy(false);
  }
  async function saveContact(k: "primary" | "backup", v: string) {
    if (!site) return;
    setContacts((c) => ({ ...c, [k]: v }));
    await supabase.from("sites").update({ [k === "primary" ? "primary_site_manager" : "backup_site_manager"]: v || null }).eq("id", site.id);
  }
  async function setTierOf(id: string, t: string) {
    await supabase.from("user_site_assignments").update({ opc_tier: t }).eq("id", id);
    await load();
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-black text-brand-900 mb-2">المصرّح لهم بالموقع</p>
        <div className="space-y-2">
          {assignments.length === 0 && <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-4 text-center">لم يُعيَّن أحد بعد — أضف مدير الموقع ومشرفي شركة التشغيل.</p>}
          {assignments.map((a) => {
            const u = userOf(a.user_id);
            const isOpc = u?.access_role === "operating_company";
            return (
              <div key={a.id} className="flex flex-wrap items-center justify-between bg-gray-50 rounded-2xl px-4 py-3 gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-brand-900 truncate">{nameOf(a.user_id)}</p>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={`text-[11px] px-2 py-0.5 rounded-md ${isOpc ? "bg-emerald-50 text-emerald-700" : "bg-brand-sky-soft text-brand-sky-dark"}`}>{isOpc ? "شركة تشغيل" : "مدير موقع"}</span>
                    {isOpc && ["supervisor", "manager"].map((t) => (
                      <button key={t} onClick={() => setTierOf(a.id, t)}
                        className={`text-[10px] px-2 py-0.5 rounded ${(a.opc_tier ?? "supervisor") === t ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-500"}`}>
                        {t === "manager" ? "مدير" : "مشرف"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => setCapsFor(capsFor === a.user_id ? null : a.user_id)} aria-label="الصلاحيات" className={`p-2 rounded-xl ${capsFor === a.user_id ? "bg-brand-900 text-white" : "text-brand-500 hover:bg-white"}`}><Settings2 size={18} /></button>
                  <button onClick={() => remove(a.id)} disabled={busy} className="text-xs text-red-500 px-2 py-2 rounded-xl hover:bg-red-50">إزالة</button>
                </div>
                {capsFor === a.user_id && (
                  <div className="basis-full w-full border-t border-gray-200 mt-2 pt-1">
                    <p className="text-[11px] font-bold text-gray-400 mt-2">صلاحيات {nameOf(a.user_id)} على هذا الموقع</p>
                    <CapabilitiesPanel supabase={supabase} userId={a.user_id} siteId={site.id} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Field label="إضافة مستخدم">
        <div className="flex gap-2">
          <select value={addUserId} onChange={(e) => setAddUserId(e.target.value)} className={INPUT}>
            <option value="">اختر...</option>
            {candidates.map((u) => <option key={u.id} value={u.id}>{u.full_name_ar || u.full_name} — {u.access_role === "site_manager" ? "مدير موقع" : "شركة تشغيل"}</option>)}
          </select>
          <button onClick={add} disabled={!addUserId || busy} className="shrink-0 px-5 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-40">أضف</button>
        </div>
        {picked?.access_role === "operating_company" && (
          <div className="flex items-center gap-2 mt-2">
            <span className="text-xs text-gray-500">درجته:</span>
            {["supervisor", "manager"].map((t) => (
              <button key={t} onClick={() => setTier(t)} className={`text-xs px-3 py-1 rounded-full font-bold ${tier === t ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-500"}`}>{t === "manager" ? "مدير" : "مشرف"}</button>
            ))}
          </div>
        )}
      </Field>

      {nu === null ? (
        <button type="button" onClick={() => setNu({ ar: "", en: "", email: "", pw: "", role: "site_manager", tier: "supervisor" })}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-brand-sky text-sm font-bold text-brand-sky-dark active:scale-[0.98]"><Plus size={16} /> إنشاء مستخدم</button>
      ) : (
        <div className="rounded-2xl border-2 border-dashed border-brand-sky bg-brand-sky-soft p-4 space-y-3">
          <p className="text-sm font-black text-brand-900">مستخدم جديد</p>
          <div className="flex gap-2">
            {([["site_manager", "مدير موقع"], ["operating_company", "شركة تشغيل"]] as const).map(([v, l]) => (
              <button key={v} type="button" onClick={() => setNu({ ...nu, role: v })}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 ${nu.role === v ? "bg-brand-900 text-white border-brand-900" : "bg-white text-brand-900 border-gray-200"}`}>{l}</button>
            ))}
          </div>
          {nu.role === "operating_company" && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">درجته:</span>
              {["supervisor", "manager"].map((t) => (
                <button key={t} type="button" onClick={() => setNu({ ...nu, tier: t })} className={`text-xs px-3 py-1 rounded-full font-bold ${nu.tier === t ? "bg-brand-900 text-white" : "bg-white text-gray-500"}`}>{t === "manager" ? "مدير" : "مشرف"}</button>
              ))}
            </div>
          )}
          <input value={nu.ar} onChange={(e) => setNu({ ...nu, ar: e.target.value })} className={INPUT} placeholder="الاسم بالعربية" />
          <input value={nu.en} onChange={(e) => setNu({ ...nu, en: e.target.value })} className={INPUT} dir="ltr" placeholder="الاسم بالإنجليزية (اختياري)" />
          <input value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} className={INPUT} dir="ltr" type="email" placeholder="البريد الإلكتروني" />
          <input value={nu.pw} onChange={(e) => setNu({ ...nu, pw: e.target.value })} className={INPUT} dir="ltr" placeholder="كلمة المرور" />
          <div className="flex gap-2">
            <button type="button" onClick={createUser} disabled={creating} className="flex-1 py-3 rounded-2xl bg-brand-lime text-brand-900 text-sm font-black disabled:opacity-50">{creating ? "جاري الإنشاء..." : "إنشاء وإضافة للموقع"}</button>
            <button type="button" onClick={() => { setNu(null); setError(""); }} aria-label="إلغاء" className="shrink-0 w-11 h-11 self-center rounded-full bg-red-500 text-white text-lg font-bold">×</button>
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-gray-50 p-4 space-y-3">
        <p className="text-sm font-black text-brand-900">جهة التواصل عند الحوادث</p>
        {(["primary", "backup"] as const).map((k) => (
          <Field key={k} label={k === "primary" ? "الرئيسي" : "الاحتياطي"}>
            <select value={contacts[k]} onChange={(e) => saveContact(k, e.target.value)} className={INPUT}>
              <option value="">—</option>
              {ctx.users.map((u) => <option key={u.id} value={u.id}>{u.full_name_ar || u.full_name}</option>)}
            </select>
          </Field>
        ))}
      </div>

      <Section title="أفراد التشغيل (الدخول بـPIN)">
        <OperatorsPanel supabase={supabase} siteId={site.id} onChanged={refresh} />
      </Section>
      <ErrorNote text={error} />
      <BigButton onClick={goNext}>التالي</BigButton>

    </div>
  );
}
