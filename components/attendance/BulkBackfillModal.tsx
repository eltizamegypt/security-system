"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import { buildDayRows } from "@/lib/utils/backfillRows";

type RoleDef  = { id: string; name: string; contractual: number };
type EquipDef = { id: string; name: string; contractual: number };

interface Props {
  sites: { id: string; name_ar: string }[];
  onClose: () => void;
  onSaved: () => void;
}

const DOW_NAMES_AR = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

export default function BulkBackfillModal({ sites, onClose, onSaved }: Props) {
  const supabase = createClient();

  const [step, setStep] = useState<"select" | "grid">("select");
  const [site, setSite] = useState("");
  const [shift, setShift] = useState<"day" | "night">("day");
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState("");

  const [shiftId, setShiftId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [roles, setRoles] = useState<RoleDef[]>([]);
  const [equip, setEquip] = useState<EquipDef[]>([]);
  const [existingDays, setExistingDays] = useState<Set<number>>(new Set());

  const [grid, setGrid]         = useState<Record<string, Record<number, number>>>({});
  const [equipGrid, setEquipGrid] = useState<Record<string, Record<number, number>>>({});

  const daysInMonth = new Date(year, month, 0).getDate();

  async function loadGrid() {
    if (!site) { setError("اختر الموقع أولاً"); return; }
    setLoading(true); setError("");

    const { data: shiftsRes } = await supabase.from("shifts").select("id, code").in("code", ["SHF-DAY", "SHF-NIGHT"]);
    const shId = shiftsRes?.find((s) => s.code === (shift === "day" ? "SHF-DAY" : "SHF-NIGHT"))?.id ?? "";
    setShiftId(shId);

    const { data: struct } = await supabase.from("site_structures").select("id").eq("site_id", site).maybeSingle();
    if (!struct) { setError("لا يوجد هيكل تنظيمي لهذا الموقع"); setLoading(false); return; }

    const monthEnd = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;
    const { data: ver } = await supabase
      .from("site_structure_versions")
      .select("id")
      .eq("site_structure_id", struct.id)
      .lte("effective_date", monthEnd)
      .order("effective_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!ver) { setError("لا يوجد إصدار هيكل فعّال في هذا الشهر"); setLoading(false); return; }
    setVersionId(ver.id);

    const [linesRes, equipRes, existingRes] = await Promise.all([
      supabase.from("structure_lines")
        .select("required_count, ref_manpower_roles(id, name_ar)")
        .eq("version_id", ver.id).eq("shift_id", shId).order("display_order"),
      supabase.from("site_equipment")
        .select("contractual_qty, ref_equipment_types(id, name_ar)")
        .eq("site_id", site).eq("status", "active"),
      supabase.from("attendance")
        .select("operational_date")
        .eq("site_id", site).eq("shift_id", shId)
        .gte("operational_date", `${year}-${String(month).padStart(2, "0")}-01`)
        .lte("operational_date", monthEnd),
    ]);

    type LR = { required_count: number; ref_manpower_roles: { id: string; name_ar: string } | null };
    type ER = { contractual_qty: number; ref_equipment_types: { id: string; name_ar: string } | null };

    const roleDefs = ((linesRes.data ?? []) as unknown as LR[])
      .filter((l) => l.ref_manpower_roles)
      .map((l) => ({ id: l.ref_manpower_roles!.id, name: l.ref_manpower_roles!.name_ar, contractual: l.required_count }));
    const equipDefs = ((equipRes.data ?? []) as unknown as ER[])
      .filter((e) => e.ref_equipment_types)
      .map((e) => ({ id: e.ref_equipment_types!.id, name: e.ref_equipment_types!.name_ar, contractual: e.contractual_qty }));

    setRoles(roleDefs);
    setEquip(equipDefs);
    setExistingDays(new Set((existingRes.data ?? []).map((r) => parseInt(r.operational_date.split("-")[2], 10))));
    setGrid({});
    setEquipGrid({});
    setStep("grid");
    setLoading(false);
  }

  function setCell(roleId: string, day: number, value: string) {
    const n = value === "" ? undefined : Math.max(0, parseInt(value) || 0);
    setGrid((prev) => {
      const next = { ...prev, [roleId]: { ...(prev[roleId] ?? {}) } };
      if (n === undefined) delete next[roleId][day];
      else next[roleId][day] = n;
      return next;
    });
  }

  function setEquipCell(equipId: string, day: number, value: string) {
    const n = value === "" ? undefined : Math.max(0, parseInt(value) || 0);
    setEquipGrid((prev) => {
      const next = { ...prev, [equipId]: { ...(prev[equipId] ?? {}) } };
      if (n === undefined) delete next[equipId][day];
      else next[equipId][day] = n;
      return next;
    });
  }

  async function saveAll(approveNow: boolean) {
    setSaving(true); setError(""); setSaveMsg("");

    const touchedDays = new Set<number>();
    Object.values(grid).forEach((byDay) => Object.keys(byDay).forEach((d) => touchedDays.add(parseInt(d))));
    Object.values(equipGrid).forEach((byDay) => Object.keys(byDay).forEach((d) => touchedDays.add(parseInt(d))));

    const daysToSave = Array.from(touchedDays).filter((d) => !existingDays.has(d)).sort((a, b) => a - b);

    if (daysToSave.length === 0) {
      setError("لا توجد بيانات جديدة للحفظ (تأكد إنك مليت خانة واحدة على الأقل، والأيام دي مش مسجّلة قبل كده)");
      setSaving(false);
      return;
    }

    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();

      let savedCount = 0;
      for (const day of daysToSave) {
        const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const code = await generateCode(supabase, "attendance", "ATT");

        const { data: att, error: attErr } = await supabase.from("attendance").insert({
          code, site_id: site, shift_id: shiftId,
          structure_version_id: versionId,
          operational_date: dateStr,
          status: approveNow ? "approved" : "submitted",
          submitted_by: meRow?.id ?? null,
          approved_by: approveNow ? (meRow?.id ?? null) : null,
          recorded_at: new Date().toISOString(),
        }).select("id").single();
        if (attErr || !att) continue;

        const { lineRows, equipRows } = buildDayRows(att.id, day, roles, equip, grid, equipGrid);
        if (lineRows.length) await supabase.from("attendance_lines").insert(lineRows);
        if (equipRows.length) await supabase.from("attendance_equipment").insert(equipRows);

        savedCount++;
      }

      setSaveMsg(`تم حفظ ${savedCount} يوم بنجاح`);
      setExistingDays((prev) => new Set(Array.from(prev).concat(daysToSave)));
      setGrid({});
      setEquipGrid({});
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع أثناء الحفظ");
    }
    setSaving(false);
  }

  const touched = new Set([
    ...Object.values(grid).flatMap((byDay) => Object.keys(byDay).map(Number)),
    ...Object.values(equipGrid).flatMap((byDay) => Object.keys(byDay).map(Number)),
  ].filter((d) => !existingDays.has(d)));
  const touchedCount = touched.size;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-5xl rounded-2xl max-h-[92vh] flex flex-col shadow-xl">

        <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
          <div>
            <h3 className="font-semibold text-gray-900">تسجيل بيانات تاريخية — دفعة واحدة</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              {step === "select" ? "اختر الموقع والوردية والشهر" : "املأ الجدول زي الإكسيل، واحفظ الكل مرة واحدة"}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>

        {step === "select" ? (
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">الموقع <span className="text-red-500">*</span></label>
              <select value={site} onChange={(e) => setSite(e.target.value)} className={INPUT}>
                <option value="">اختر الموقع...</option>
                {sites.map((s) => <option key={s.id} value={s.id}>{s.name_ar}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">الوردية</label>
              <div className="flex gap-2">
                {(["day", "night"] as const).map((sh) => (
                  <button key={sh} onClick={() => setShift(sh)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                      shift === sh ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                    }`}>
                    {sh === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">الشهر</label>
                <select value={month} onChange={(e) => setMonth(parseInt(e.target.value))} className={INPUT}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>{new Date(2000, m - 1, 1).toLocaleDateString("ar-EG", { month: "long" })}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">السنة</label>
                <input type="number" value={year} onChange={(e) => setYear(parseInt(e.target.value) || year)} className={INPUT} dir="ltr" />
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-auto px-5 py-4">
            {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-3">{error}</p>}
            {saveMsg && <p className="text-sm text-emerald-700 bg-emerald-50 px-3 py-2 rounded-lg mb-3">✓ {saveMsg}</p>}

            <div dir="ltr" className="min-w-max">
              <table className="border-collapse text-xs">
                <thead>
                  <tr>
                    <th className="sticky right-0 bg-[#0E1A2C] text-white px-3 py-2 font-medium text-right min-w-[140px] z-10">Role</th>
                    <th className="bg-[#0E1A2C] text-white px-2 py-2 font-medium min-w-[40px]">Man.</th>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                      const dt = new Date(year, month - 1, d);
                      const isExisting = existingDays.has(d);
                      return (
                        <th key={d} className={`px-1 py-1 font-medium min-w-[38px] text-center ${isExisting ? "bg-gray-300 text-gray-500" : "bg-[#C4DA00] text-[#11192B]"}`}>
                          <div>{d}</div>
                          <div className="text-[8px] opacity-70">{DOW_NAMES_AR[dt.getDay()].slice(0,3)}</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {roles.map((r) => (
                    <tr key={r.id} className="border-t border-gray-100">
                      <td className="sticky right-0 bg-white px-3 py-1.5 font-medium text-gray-800">{r.name}</td>
                      <td className="text-center px-2 py-1.5 text-gray-400">{r.contractual}</td>
                      {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                        const isExisting = existingDays.has(d);
                        return (
                          <td key={d} className="p-0.5">
                            <input
                              type="number" min={0} max={r.contractual}
                              disabled={isExisting}
                              value={grid[r.id]?.[d] ?? ""}
                              placeholder={touched.has(d) ? "0" : undefined}
                              onChange={(e) => setCell(r.id, d, e.target.value)}
                              className={`w-9 text-center text-xs border rounded py-1 focus:outline-none focus:ring-1 focus:ring-emerald-400 ${
                                isExisting ? "bg-gray-100 text-gray-300 border-gray-100" : "border-gray-200"
                              }`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  {equip.length > 0 && (
                    <>
                      <tr><td colSpan={daysInMonth + 2} className="px-3 pt-3 pb-1 text-[11px] font-bold text-gray-500">🔧 المعدات</td></tr>
                      {equip.map((e) => (
                        <tr key={e.id} className="border-t border-gray-100">
                          <td className="sticky right-0 bg-white px-3 py-1.5 font-medium text-gray-800">{e.name}</td>
                          <td className="text-center px-2 py-1.5 text-gray-400">{e.contractual}</td>
                          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                            const isExisting = existingDays.has(d);
                            return (
                              <td key={d} className="p-0.5">
                                <input
                                  type="number" min={0} max={e.contractual}
                                  disabled={isExisting}
                                  value={equipGrid[e.id]?.[d] ?? ""}
                                  placeholder={touched.has(d) ? "0" : undefined}
                                  onChange={(ev) => setEquipCell(e.id, d, ev.target.value)}
                                  className={`w-9 text-center text-xs border rounded py-1 focus:outline-none focus:ring-1 focus:ring-emerald-400 ${
                                    isExisting ? "bg-gray-100 text-gray-300 border-gray-100" : "border-gray-200"
                                  }`}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-[10px] text-gray-400 mt-3">الأعمدة الرمادية = أيام مسجّلة بالفعل (غير قابلة للتعديل هنا)</p>
          </div>
        )}

        <div className="px-5 py-3 border-t bg-gray-50 shrink-0">
          {step === "select" ? (
            <button onClick={loadGrid} disabled={loading || !site}
              className="w-full bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-700 disabled:opacity-50">
              {loading ? "جارٍ التحميل..." : "تحميل الجدول ←"}
            </button>
          ) : (
            <div className="flex gap-2">
              <button onClick={() => setStep("select")} className="px-4 py-2.5 rounded-xl text-sm text-gray-600 border border-gray-200 hover:bg-gray-50">← رجوع</button>
              <button onClick={() => saveAll(false)} disabled={saving || touchedCount === 0}
                className="flex-1 border border-emerald-200 text-emerald-700 bg-emerald-50 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 disabled:opacity-50">
                {saving ? "جارٍ الحفظ..." : `حفظ للمراجعة (${touchedCount} يوم)`}
              </button>
              <button onClick={() => saveAll(true)} disabled={saving || touchedCount === 0}
                className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
                {saving ? "جارٍ الحفظ..." : `حفظ واعتماد (${touchedCount} يوم)`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const INPUT = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-300 bg-white";
