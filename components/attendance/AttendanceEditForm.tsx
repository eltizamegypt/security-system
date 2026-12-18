"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { X } from "lucide-react";
import TypableCount from "./TypableCount";
import { applyAttendanceEdits } from "@/lib/utils/attendanceEdits";

type RoleRow = { lineId: string | null; roleId: string; role: string; required: number; before: number; present: number; order: number };
type EquipRow = { equipId: string | null; equipTypeId: string; name: string; contractual: number; before: number; available: number; damaged: boolean; note: string };

function coveragePct(present: number, required: number) {
  return required > 0 ? Math.round((present / required) * 100) : 0;
}
function inputStyle(present: number, required: number): string {
  const base = "w-16 h-12 text-center text-xl font-black border-2 rounded-2xl focus:outline-none";
  if (present === 0) return `${base} border-gray-200 bg-white text-gray-700`;
  if (present < required) return `${base} border-amber-300 bg-amber-50 text-amber-700`;
  return `${base} border-emerald-400 bg-emerald-50 text-emerald-700`;
}

export default function AttendanceEditForm({
  attId, siteId, siteName, date, shift, onClose, onSaved,
}: {
  attId: string;
  siteId: string;
  siteName: string;
  date: string;
  shift: "day" | "night";
  onClose: () => void;
  onSaved: () => void;
}) {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [roleRows, setRoleRows] = useState<RoleRow[]>([]);
  const [equipRows, setEquipRows] = useState<EquipRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [linesRes, equipRes] = await Promise.all([
        supabase.from("attendance_lines").select("id, role_id, required_count, present_count, ref_manpower_roles(name_ar, display_order)").eq("attendance_id", attId),
        supabase.from("attendance_equipment").select("id, equipment_type_id, contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)").eq("attendance_id", attId),
      ]);
      if (cancelled) return;
      type LineRow = { id: string; role_id: string; required_count: number; present_count: number; ref_manpower_roles: { name_ar: string; display_order: number | null } | null };
      type EquipDbRow = { id: string; equipment_type_id: string; contractual_qty: number; available_qty: number; damaged_flag: boolean; damaged_note: string | null; ref_equipment_types: { name_ar: string } | null };
      const lines = (linesRes.data ?? []) as unknown as LineRow[];
      const equip = (equipRes.data ?? []) as unknown as EquipDbRow[];

      const roles: RoleRow[] = lines.map((l) => ({
        lineId: l.id, roleId: l.role_id, role: l.ref_manpower_roles?.name_ar ?? "—", required: l.required_count,
        before: l.present_count, present: l.present_count, order: l.ref_manpower_roles?.display_order ?? 999,
      }));
      const equipRows: EquipRow[] = equip.map((e) => ({
        equipId: e.id, equipTypeId: e.equipment_type_id, name: e.ref_equipment_types?.name_ar ?? "—", contractual: e.contractual_qty,
        before: e.available_qty, available: e.available_qty, damaged: e.damaged_flag, note: e.damaged_note ?? "",
      }));

      const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shift === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
      const { data: structRow } = await supabase.from("site_structures").select("id").eq("site_id", siteId).eq("status", "active").maybeSingle();
      const { data: versionRow } = structRow
        ? await supabase.from("site_structure_versions").select("id").eq("site_structure_id", structRow.id).order("version_no", { ascending: false }).limit(1).maybeSingle()
        : { data: null };

      if (versionRow && shiftRow && !cancelled) {
        const { data: structLines } = await supabase.from("structure_lines")
          .select("required_count, role_id, ref_manpower_roles(name_ar, display_order)")
          .eq("version_id", versionRow.id).eq("shift_id", shiftRow.id);
        type StructLine = { required_count: number; role_id: string; ref_manpower_roles: { name_ar: string; display_order: number | null } | null };
        const existingRoleIds = new Set(roles.map((r) => r.roleId));
        ((structLines ?? []) as unknown as StructLine[]).forEach((sl) => {
          if (existingRoleIds.has(sl.role_id)) return;
          roles.push({
            lineId: null, roleId: sl.role_id, role: sl.ref_manpower_roles?.name_ar ?? "—", required: sl.required_count,
            before: 0, present: 0, order: sl.ref_manpower_roles?.display_order ?? 999,
          });
        });
      }
      if (!cancelled) {
        const { data: siteEquip } = await supabase.from("site_equipment")
          .select("contractual_qty, equipment_type_id, ref_equipment_types(name_ar)")
          .eq("site_id", siteId).eq("status", "active");
        type SiteEquipRow = { contractual_qty: number; equipment_type_id: string; ref_equipment_types: { name_ar: string } | null };
        const existingEquipIds = new Set(equipRows.map((e) => e.equipTypeId));
        ((siteEquip ?? []) as unknown as SiteEquipRow[]).forEach((se) => {
          if (existingEquipIds.has(se.equipment_type_id)) return;
          equipRows.push({
            equipId: null, equipTypeId: se.equipment_type_id, name: se.ref_equipment_types?.name_ar ?? "—", contractual: se.contractual_qty,
            before: 0, available: 0, damaged: false, note: "",
          });
        });
      }

      if (cancelled) return;
      setRoleRows(roles.sort((a, b) => a.order - b.order));
      setEquipRows(equipRows);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [attId]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalRequired = roleRows.reduce((s, r) => s + r.required, 0);
  const totalPresent = roleRows.reduce((s, r) => s + r.present, 0);
  const pct = coveragePct(totalPresent, totalRequired);
  const changed = roleRows.some((r) => r.present !== r.before) || equipRows.some((e) => e.available !== e.before);

  async function save() {
    if (reason.trim().length < 3) { setError("اكتب سبب التعديل أولًا"); return; }
    setSaving(true);
    setError("");
    const res = await applyAttendanceEdits([{
      attendance_id: attId,
      lines: roleRows.filter((r) => r.present !== r.before).map((r) => ({ id: r.lineId, role_id: r.roleId, present: r.present })),
      equipment: equipRows.filter((e) => e.available !== e.before).map((e) => ({ id: e.equipId, equipment_type_id: e.equipTypeId, available: e.available, damaged: e.damaged, note: e.note })),
    }], reason.trim());
    setSaving(false);
    if (res.error) { setError(res.error); return; }
    onSaved();
    onClose();
  }

  const dateLabel = new Date(date + "T00:00:00").toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 shrink-0">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-gray-900 text-sm truncate">تعديل تمام معتمد — {siteName}</p>
            <p className="text-[11px] text-gray-400">{shift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"} · {dateLabel}</p>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:scale-90">
            <X size={15} strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="px-4 pt-4 space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="bg-gray-50 rounded-2xl h-16 animate-pulse" />)}
            </div>
          ) : (
            <>
              <div className="px-4 pt-3 pb-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-gray-400 font-medium">التغطية بعد التعديل</span>
                  <span className="text-sm font-black text-brand-900">{pct}%</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-brand-900" style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
              </div>

              <div className="px-4 pt-3 space-y-2">
                {roleRows.map((row, i) => (
                  <div key={row.lineId ?? `new-${row.roleId}`} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                        {row.role}
                        {!row.lineId && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600">غير مسجّلة في هذا اليوم</span>
                        )}
                      </p>
                      <p className="text-[11px] text-gray-400">مطلوب: {row.required} {row.present !== row.before && <span className="text-amber-600 font-bold">(كان {row.before})</span>}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button type="button" onClick={() => setRoleRows((p) => p.map((r, j) => j === i ? { ...r, present: Math.max(0, r.present - 1) } : r))}
                        className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">−</button>
                      <TypableCount
                        className={inputStyle(row.present, row.required)}
                        display={row.present}
                        initial={String(row.present)}
                        max={row.required}
                        onCommit={(n) => setRoleRows((p) => p.map((r, j) => j === i ? { ...r, present: n } : r))}
                      />
                      <button type="button" onClick={() => setRoleRows((p) => p.map((r, j) => j === i ? { ...r, present: Math.min(r.required, r.present + 1) } : r))}
                        className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">+</button>
                    </div>
                  </div>
                ))}

                {equipRows.length > 0 && (
                  <>
                    <div className="flex items-center gap-3 mt-3 mb-1 px-1">
                      <div className="flex-1 h-px bg-gray-200" />
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">المعدات</span>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>
                    {equipRows.map((row, i) => (
                      <div key={row.equipId ?? `new-${row.equipTypeId}`} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-3">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="flex-1">
                            <p className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
                              {row.name}
                              {!row.equipId && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-600">غير مسجّلة في هذا اليوم</span>
                              )}
                            </p>
                            <p className="text-[11px] text-gray-400">تعاقدي: {row.contractual} {row.available !== row.before && <span className="text-amber-600 font-bold">(كان {row.before})</span>}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button type="button" onClick={() => setEquipRows((p) => p.map((r, j) => j === i ? { ...r, available: Math.max(0, r.available - 1) } : r))}
                              className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">−</button>
                            <TypableCount
                              className={inputStyle(row.available, row.contractual)}
                              display={row.available}
                              initial={String(row.available)}
                              max={row.contractual}
                              onCommit={(n) => setEquipRows((p) => p.map((r, j) => j === i ? { ...r, available: n } : r))}
                            />
                            <button type="button" onClick={() => setEquipRows((p) => p.map((r, j) => j === i ? { ...r, available: Math.min(r.contractual, r.available + 1) } : r))}
                              className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">+</button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setEquipRows((p) => p.map((r, j) => j === i ? { ...r, damaged: !r.damaged, note: r.damaged ? "" : r.note } : r))}
                            className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${row.damaged ? "bg-orange-50 border-orange-200 text-orange-600" : "border-gray-200 text-gray-400 hover:bg-gray-50"}`}>
                            ⚠️ تالف
                          </button>
                          {row.damaged && (
                            <input value={row.note} onChange={(e) => setEquipRows((p) => p.map((r, j) => j === i ? { ...r, note: e.target.value } : r))}
                              placeholder="وصف التلف..." className="flex-1 text-xs border border-orange-200 bg-orange-50 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-200" />
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>

              {error && (
                <div className="mx-4 mt-3 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-center">
                  <p className="text-red-600 font-medium text-sm">{error}</p>
                </div>
              )}
            </>
          )}
        </div>

        {!loading && (
          <div className="px-4 py-3 border-t border-gray-100 shrink-0">
            {changed && <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب التعديل (إلزامي)" aria-label="سبب التعديل" className="w-full mb-2 border border-gray-300 rounded-xl px-3 py-2.5 text-[13px] focus:outline-none focus:ring-2 focus:ring-brand-900" />}
            <button onClick={save} disabled={!changed || saving}
              className={`w-full py-3.5 rounded-2xl text-sm font-bold transition-all ${!changed || saving ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-brand-900 text-white active:scale-[0.98]"}`}>
              {saving ? "..." : changed ? "حفظ التعديل وإرسال الإشعار" : "لا توجد تغييرات"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
