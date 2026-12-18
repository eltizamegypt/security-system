"use client";

import { useCallback,useEffect,useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Plus,Trash2 } from "lucide-react";
import { generateCode } from "@/lib/utils/generateCode";
import { BigButton,ErrorNote,INPUT,Section,Stepper } from "./WizardBits";

type Shift = { id: string; code: string; name: string; start_time: string | null };
type Role = { id: string; name_ar: string };
type EqType = { id: string; name_ar: string };
type EqRow = { id: string; equipment_type_id: string; contractual_qty: number };

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function NewItemInline({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (name: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit() {
    const n = name.trim();
    if (!n) return;
    setBusy(true); setErr("");
    const e = await onAdd(n);
    setBusy(false);
    if (e) { setErr(e); return; }
    setName(""); setOpen(false);
  }
  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="text-xs font-bold text-brand-sky-dark flex items-center gap-1"><Plus size={14} /> {label}</button>
  );
  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <input value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} className={INPUT} placeholder={placeholder} autoFocus
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }} />
        <button type="button" onClick={submit} disabled={busy} className="shrink-0 px-4 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-50">{busy ? "..." : "إضافة"}</button>
        <button type="button" onClick={() => { setOpen(false); setErr(""); }} aria-label="إلغاء" className="shrink-0 w-10 h-10 self-center rounded-full bg-red-500 text-white text-base font-bold">×</button>
      </div>
      {err && <p className="text-xs text-red-600">{err}</p>}
    </div>
  );
}

export default function StructureEditor({ supabase, siteId, onChanged }: { supabase: SupabaseClient; siteId: string; onChanged: () => void }) {
  const [loading, setLoading] = useState(true);
  const [contractId, setContractId] = useState<string | null>(null);
  const [structId, setStructId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [versionNo, setVersionNo] = useState(0);
  const [hasAttendance, setHasAttendance] = useState(false);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [eqTypes, setEqTypes] = useState<EqType[]>([]);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [cells, setCells] = useState<Record<string, Record<string, number>>>({});
  const [dirty, setDirty] = useState(false);
  const [equipment, setEquipment] = useState<EqRow[]>([]);
  const [addRole, setAddRole] = useState("");
  const [addEq, setAddEq] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const [ctrRes, shRes, roleRes, eqTypeRes, attRes] = await Promise.all([
      supabase.from("contracts").select("id").eq("site_id", siteId).neq("status", "archived").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("shifts").select("id, code, name, start_time").order("start_time"),
      supabase.from("ref_manpower_roles").select("id, name_ar, display_order").eq("status", "active").order("display_order"),
      supabase.from("ref_equipment_types").select("id, name_ar").eq("status", "active").order("display_order"),
      supabase.from("attendance").select("id", { count: "exact", head: true }).eq("site_id", siteId),
    ]);
    setShifts((shRes.data ?? []) as Shift[]);
    setRoles((roleRes.data ?? []) as Role[]);
    setEqTypes((eqTypeRes.data ?? []) as EqType[]);
    setHasAttendance((attRes.count ?? 0) > 0);

    const ctr = ctrRes.data as { id: string } | null;
    setContractId(ctr?.id ?? null);
    setStructId(null); setVersionId(null); setVersionNo(0); setRoleIds([]); setCells({});
    if (ctr) {
      const { data: st } = await supabase.from("site_structures").select("id").eq("contract_id", ctr.id).maybeSingle();
      if (st) {
        setStructId(st.id as string);
        const { data: ver } = await supabase.from("site_structure_versions").select("id, version_no")
          .eq("site_structure_id", st.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
        if (ver) {
          setVersionId(ver.id as string); setVersionNo(ver.version_no as number);
          const { data: lines } = await supabase.from("structure_lines").select("role_id, shift_id, required_count, display_order")
            .eq("version_id", ver.id).order("display_order");
          const c: Record<string, Record<string, number>> = {};
          const order: string[] = [];
          ((lines ?? []) as { role_id: string; shift_id: string; required_count: number }[]).forEach((l) => {
            if (!c[l.role_id]) { c[l.role_id] = {}; order.push(l.role_id); }
            c[l.role_id][l.shift_id] = l.required_count;
          });
          setCells(c); setRoleIds(order);
        }
      }
      const { data: eq } = await supabase.from("site_equipment").select("id, equipment_type_id, contractual_qty").eq("site_id", siteId).eq("status", "active");
      setEquipment((eq ?? []) as EqRow[]);
    } else setEquipment([]);
    setDirty(false);
    setLoading(false);
  }, [supabase, siteId]);

  useEffect(() => { load(); }, [load]);

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name_ar ?? "—";
  const eqName = (id: string) => eqTypes.find((e) => e.id === id)?.name_ar ?? "—";

  function setCell(roleId: string, shiftId: string, n: number) {
    setCells((c) => ({ ...c, [roleId]: { ...(c[roleId] ?? {}), [shiftId]: n } }));
    setDirty(true); setNotice("");
  }
  function addRoleRow() {
    if (!addRole || roleIds.includes(addRole)) return;
    setRoleIds((r) => [...r, addRole]);
    setCells((c) => ({ ...c, [addRole]: Object.fromEntries(shifts.map((s) => [s.id, 1])) }));
    setAddRole(""); setDirty(true);
  }
  async function createRole(name: string): Promise<string | null> {
    if (roles.some((r) => r.name_ar.trim().toLowerCase() === name.toLowerCase())) return "هذا الدور موجود بالفعل في القائمة";
    const code = await generateCode(supabase, "ref_manpower_roles", "ROL");
    const { data: last } = await supabase.from("ref_manpower_roles").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error: e } = await supabase.from("ref_manpower_roles")
      .insert({ code, name, name_ar: name, status: "active", display_order: ((last?.display_order as number | null) ?? 0) + 1 }).select("id, name_ar").single();
    if (e || !data) return e?.message || "تعذّرت الإضافة";
    const role = data as Role;
    setRoles((r) => [...r, role]);
    setRoleIds((r) => [...r, role.id]);
    setCells((c) => ({ ...c, [role.id]: Object.fromEntries(shifts.map((sh) => [sh.id, 1])) }));
    setDirty(true);
    return null;
  }
  async function createEquipmentType(name: string): Promise<string | null> {
    if (eqTypes.some((t) => t.name_ar.trim().toLowerCase() === name.toLowerCase())) return "هذه المعدة موجودة بالفعل في القائمة";
    const code = await generateCode(supabase, "ref_equipment_types", "EQP");
    const { data: last } = await supabase.from("ref_equipment_types").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error: e } = await supabase.from("ref_equipment_types")
      .insert({ code, name, name_ar: name, status: "active", display_order: ((last?.display_order as number | null) ?? 0) + 1 }).select("id, name_ar").single();
    if (e || !data) return e?.message || "تعذّرت الإضافة";
    const t = data as EqType;
    setEqTypes((l) => [...l, t]);
    const { error: e2 } = await supabase.from("site_equipment").insert({
      site_id: siteId, equipment_type_id: t.id, contractual_qty: 1, status: "active", structure_version_id: versionId,
    });
    if (e2) return e2.message;
    await load(); onChanged();
    return null;
  }
  function removeRoleRow(id: string) {
    setRoleIds((r) => r.filter((x) => x !== id));
    setCells((c) => { const n = { ...c }; delete n[id]; return n; });
    setDirty(true);
  }

  async function saveStructure() {
    if (!contractId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      let sid = structId;
      if (!sid) {
        const code = await generateCode(supabase, "site_structures", "STR");
        const { data, error: e } = await supabase.from("site_structures").insert({ code, site_id: siteId, contract_id: contractId, status: "active" }).select("id").single();
        if (e) throw e;
        sid = data.id as string;
      }
      const lines: { role_id: string; shift_id: string; required_count: number; display_order: number }[] = [];
      let order = 1;
      shifts.forEach((s) => roleIds.forEach((rid) => {
        const n = cells[rid]?.[s.id] ?? 0;
        if (n > 0) lines.push({ role_id: rid, shift_id: s.id, required_count: n, display_order: order++ });
      }));
      if (lines.length === 0) throw new Error("أضف دورًا واحدًا على الأقل بعدد أكبر من صفر");

      let vid = versionId;
      let message = "تم حفظ الهيكل";
      if (vid && !hasAttendance) {
        const { error: dErr } = await supabase.from("structure_lines").delete().eq("version_id", vid);
        if (dErr) throw dErr;
      } else {
        const eff = todayStr();
        const { data: ver, error: vErr } = await supabase.from("site_structure_versions")
          .insert({ site_structure_id: sid, version_no: versionNo + 1, effective_date: eff, valid_from: eff }).select("id").single();
        if (vErr) throw vErr;
        vid = ver.id as string;
        if (versionNo > 0) message = `تم حفظ الهيكل كإصدار جديد ساري من اليوم (إصدار ${versionNo + 1}) — الإصدارات السابقة محفوظة`;
        await supabase.from("site_equipment").update({ structure_version_id: vid }).eq("site_id", siteId).eq("status", "active");
      }
      const { error: lErr } = await supabase.from("structure_lines").insert(lines.map((l) => ({ ...l, version_id: vid })));
      if (lErr) throw lErr;
      setNotice(message);
      await load(); onChanged();
    } catch (e) {
      setError((e as { message?: string })?.message || "تعذّر حفظ الهيكل");
    }
    setSaving(false);
  }

  async function addEquipment() {
    if (!addEq || !contractId) return;
    const { error: e } = await supabase.from("site_equipment").insert({
      site_id: siteId, equipment_type_id: addEq, contractual_qty: 1, status: "active", structure_version_id: versionId,
    });
    if (e) setError(e.message);
    setAddEq("");
    await load(); onChanged();
  }
  async function setQty(row: EqRow, n: number) {
    setEquipment((l) => l.map((r) => (r.id === row.id ? { ...r, contractual_qty: n } : r)));
    await supabase.from("site_equipment").update({ contractual_qty: n }).eq("id", row.id);
  }
  async function removeEquipment(row: EqRow) {
    await supabase.from("site_equipment").update({ status: "archived" }).eq("id", row.id);
    await load(); onChanged();
  }

  if (loading) return <p className="text-center text-sm text-gray-400 py-6">جاري التحميل...</p>;
  if (!contractId) return <p className="text-sm bg-amber-50 text-amber-700 rounded-xl px-4 py-3 font-medium">فعّل العقد في المرحلة السابقة أولًا — الهيكل والمعدات بيتربطوا بالعقد.</p>;

  const total = (shiftId: string) => roleIds.reduce((a, r) => a + (cells[r]?.[shiftId] ?? 0), 0);
  const freeRoles = roles.filter((r) => !roleIds.includes(r.id));
  const freeEq = eqTypes.filter((e) => !equipment.some((x) => x.equipment_type_id === e.id));

  return (
    <div className="space-y-4">
      <Section title="الهيكل الوظيفي">
        {roleIds.length === 0 ? (
          <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-4 text-center">لسه ما اتحددش — أضف الأدوار من تحت.</p>
        ) : (
          <div className="space-y-2">
            {roleIds.map((rid) => (
              <div key={rid} className="bg-gray-50 rounded-xl px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-black text-brand-900">{roleName(rid)}</span>
                  <button onClick={() => removeRoleRow(rid)} aria-label="حذف الدور" className="text-red-400 hover:text-red-600 p-1"><Trash2 size={16} /></button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  {shifts.map((s) => (
                    <div key={s.id} className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-[11px] font-bold text-gray-400">{s.name}</span>
                      <Stepper value={cells[rid]?.[s.id] ?? 0} onChange={(n) => setCell(rid, s.id, n)} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl bg-brand-900 text-white px-4 py-2.5">
              <span className="text-xs font-bold text-white/60">الإجمالي</span>
              <span className="flex gap-4 text-sm font-black">
                {shifts.map((s) => <span key={s.id}><span className="text-[11px] font-bold text-white/50 ml-1">{s.name}</span>{total(s.id)}</span>)}
              </span>
            </div>
          </div>
        )}
        {freeRoles.length > 0 && (
          <div className="flex gap-2">
            <select value={addRole} onChange={(e) => setAddRole(e.target.value)} className={INPUT}>
              <option value="">+ إضافة دور...</option>
              {freeRoles.map((r) => <option key={r.id} value={r.id}>{r.name_ar}</option>)}
            </select>
            <button onClick={addRoleRow} disabled={!addRole} className="shrink-0 px-5 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-40">أضف</button>
          </div>
        )}
        <NewItemInline label="دور جديد" placeholder="اسم الدور" onAdd={createRole} />
        <ErrorNote text={error} />
        {notice && <p className="text-sm bg-emerald-50 text-emerald-700 rounded-xl px-4 py-2.5 font-medium">{notice}</p>}
        <BigButton onClick={saveStructure} disabled={saving || !dirty}>{saving ? "جاري الحفظ..." : dirty ? "حفظ الهيكل" : "الهيكل محفوظ"}</BigButton>
      </Section>

      <Section title="المعدات المتفق عليها">
        {equipment.length === 0 && <p className="text-xs text-gray-400 text-center py-2">مفيش معدات متفق عليها.</p>}
        {equipment.map((row) => (
          <div key={row.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2 gap-2">
            <span className="text-sm font-bold text-brand-900 truncate">{eqName(row.equipment_type_id)}</span>
            <div className="flex items-center gap-2">
              <Stepper value={row.contractual_qty} min={1} onChange={(n) => setQty(row, n)} />
              <button onClick={() => removeEquipment(row)} aria-label="حذف المعدة" className="text-red-400 hover:text-red-600"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
        {freeEq.length > 0 && (
          <div className="flex gap-2">
            <select value={addEq} onChange={(e) => setAddEq(e.target.value)} className={INPUT}>
              <option value="">+ إضافة معدة...</option>
              {freeEq.map((e) => <option key={e.id} value={e.id}>{e.name_ar}</option>)}
            </select>
            <button onClick={addEquipment} disabled={!addEq} className="shrink-0 px-5 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-40">أضف</button>
          </div>
        )}
        <NewItemInline label="معدة جديدة" placeholder="اسم المعدة" onAdd={createEquipmentType} />
      </Section>
    </div>
  );
}
