"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import { compressImage } from "@/lib/utils/image";
import { X } from "lucide-react";
import TypableCount from "./TypableCount";

type RoleEntry = { roleId: string; role: string; required: number; present: number };
type EquipEntry = { equipTypeId: string; name: string; contractual: number; available: number; damaged: boolean; note: string };
type Step = "checking" | "already" | "form" | "review";

function coveragePct(present: number, required: number) {
  return required > 0 ? Math.round((present / required) * 100) : 0;
}
function barColor(pct: number) {
  if (pct === 0) return "bg-red-500";
  if (pct < 100) return "bg-amber-400";
  return "bg-emerald-500";
}
function coverageTextColor(pct: number) {
  if (pct === 0) return "text-red-500";
  if (pct < 100) return "text-amber-500";
  return "text-emerald-600";
}
function inputStyle(present: number, required: number, touched: boolean): string {
  const base = "w-16 h-12 text-center text-xl font-black border-2 rounded-2xl focus:outline-none";
  if (!touched || present === 0) return `${base} border-gray-200 bg-white text-gray-700`;
  if (present < required) return `${base} border-amber-300 bg-amber-50 text-amber-700`;
  return `${base} border-emerald-400 bg-emerald-50 text-emerald-700`;
}

export default function AttendanceRaiseForm({
  siteId, siteName, shift, date, operatorId, allowInstantApprove, onClose, onSaved,
}: {
  siteId: string;
  siteName: string;
  shift: "day" | "night";
  date: string;
  operatorId: string | null;
  allowInstantApprove?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const supabase = createClient();
  const [step, setStep] = useState<Step>("checking");
  const [existingStatus, setExistingStatus] = useState<string | null>(null);
  const [existingId, setExistingId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [roleEntries, setRoleEntries] = useState<RoleEntry[]>([]);
  const [equipEntries, setEquipEntries] = useState<EquipEntry[]>([]);
  const [touched, setTouched] = useState<boolean[]>([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [requirePhotos, setRequirePhotos] = useState(false);
  const [logbookPhotoUrl, setLogbookPhotoUrl] = useState<string | null>(null);
  const [teamPhotoUrls, setTeamPhotoUrls] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<"logbook" | "team" | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setStep("checking");
      setError("");
      const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shift === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
      if (!shiftRow) { if (!cancelled) { setError("لم يتم تحميل بيانات الورديات"); setStep("form"); } return; }

      const { data: existing } = await supabase
        .from("attendance").select("id, status")
        .eq("site_id", siteId).eq("shift_id", shiftRow.id).eq("operational_date", date).maybeSingle();

      if (cancelled) return;

      if (existing && (existing.status === "submitted" || existing.status === "approved")) {
        setExistingStatus(existing.status);
        setExistingId(existing.id);
        setStep("already");
        return;
      }

      const { data: struct } = await supabase.from("site_structures").select("id").eq("site_id", siteId).eq("status", "active").maybeSingle();
      if (!struct) { if (!cancelled) { setError("لا يوجد هيكل تنظيمي لهذا الموقع"); setStep("form"); } return; }

      const { data: version } = await supabase.from("site_structure_versions").select("id")
        .eq("site_structure_id", struct.id).order("version_no", { ascending: false }).limit(1).maybeSingle();
      if (!version) { if (!cancelled) { setError("لا يوجد إصدار هيكل لهذا الموقع"); setStep("form"); } return; }
      if (cancelled) return;
      setVersionId(version.id);

      const [linesRes, equipRes, settingsRes] = await Promise.all([
        supabase.from("structure_lines").select("id, required_count, display_order, ref_manpower_roles(id, name_ar)")
          .eq("version_id", version.id).eq("shift_id", shiftRow.id).order("display_order"),
        supabase.from("site_equipment").select("contractual_qty, ref_equipment_types(id, name_ar)")
          .eq("site_id", siteId).eq("status", "active"),
        supabase.from("system_settings").select("require_attendance_photos").eq("id", 1).maybeSingle(),
      ]);
      if (cancelled) return;

      type LineRow = { id: string; required_count: number; ref_manpower_roles: { id: string; name_ar: string } | null };
      type EquipRow = { contractual_qty: number; ref_equipment_types: { id: string; name_ar: string } | null };

      setRoleEntries(((linesRes.data ?? []) as unknown as LineRow[]).map((l) => ({
        roleId: l.ref_manpower_roles?.id ?? "", role: l.ref_manpower_roles?.name_ar ?? "—", required: l.required_count, present: 0,
      })));
      setEquipEntries(((equipRes.data ?? []) as unknown as EquipRow[]).map((e) => ({
        equipTypeId: e.ref_equipment_types?.id ?? "", name: e.ref_equipment_types?.name_ar ?? "—",
        contractual: e.contractual_qty, available: e.contractual_qty, damaged: false, note: "",
      })));
      setRequirePhotos(!!settingsRes.data?.require_attendance_photos);
      setExistingId(existing?.id ?? null);
      setStep("form");
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, shift, date]);

  async function uploadPhoto(file: File): Promise<string | null> {
    const compressed = await compressImage(file);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
    const { error: upErr } = await supabase.storage.from("attendance-photos").upload(path, compressed);
    if (upErr) return null;
    const { data } = supabase.storage.from("attendance-photos").getPublicUrl(path);
    return data.publicUrl;
  }
  async function handleLogbookPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto("logbook");
    const url = await uploadPhoto(file);
    if (url) setLogbookPhotoUrl(url);
    setUploadingPhoto(null);
  }
  async function handleTeamPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || teamPhotoUrls.length >= 3) return;
    setUploadingPhoto("team");
    const url = await uploadPhoto(file);
    if (url) setTeamPhotoUrls((prev) => [...prev, url]);
    setUploadingPhoto(null);
  }

  const totalRequired = roleEntries.reduce((s, r) => s + r.required, 0);
  const totalPresent = roleEntries.reduce((s, r) => s + r.present, 0);
  const pct = coveragePct(totalPresent, totalRequired);
  const allZero = totalPresent === 0;
  const totalShortage = roleEntries.reduce((s, r) => s + Math.max(0, r.required - r.present), 0);

  async function submit(approveNow: boolean) {
    if (requirePhotos && (!logbookPhotoUrl || teamPhotoUrls.length === 0)) {
      setError("التوثيق إجباري: لازم صورة دفتر التمام وصورة واحدة على الأقل للأفراد");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const { data: shiftRow } = await supabase.from("shifts").select("id").eq("code", shift === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
      const shiftId = shiftRow?.id;
      if (!shiftId) { setError("لم يتم تحميل بيانات الورديات"); setSubmitting(false); return; }

      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: userRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
      const meId = userRow?.id ?? null;
      const finalStatus = approveNow ? "approved" : "submitted";

      let attId: string;
      if (existingId) {
        attId = existingId;
        const { error: updErr } = await supabase.from("attendance").update({
          structure_version_id: versionId ?? undefined,
          status: finalStatus,
          submitted_by: meId,
          operator_id: operatorId,
          approved_by: approveNow ? meId : null,
          recorded_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          logbook_photo_url: logbookPhotoUrl,
          team_photo_urls: teamPhotoUrls,
        }).eq("id", attId);
        if (updErr) { setError(updErr.message); setSubmitting(false); return; }
        await supabase.from("attendance_lines").delete().eq("attendance_id", attId);
        await supabase.from("attendance_equipment").delete().eq("attendance_id", attId);
      } else {
        const code = await generateCode(supabase, "attendance", "ATT");
        const { data: att, error: attErr } = await supabase.from("attendance").insert({
          code, site_id: siteId, shift_id: shiftId,
          structure_version_id: versionId ?? undefined,
          operational_date: date,
          status: finalStatus,
          submitted_by: meId,
          operator_id: operatorId,
          approved_by: approveNow ? meId : null,
          recorded_at: new Date().toISOString(),
          logbook_photo_url: logbookPhotoUrl,
          team_photo_urls: teamPhotoUrls,
        }).select("id").single();
        if (attErr || !att) { setError(attErr?.message ?? "فشل حفظ الحضور، حاول مرة أخرى"); setSubmitting(false); return; }
        attId = att.id;
      }

      const validLines = roleEntries.filter((r) => r.roleId);
      if (validLines.length > 0) {
        await supabase.from("attendance_lines").insert(
          validLines.map((r) => ({ attendance_id: attId, role_id: r.roleId, required_count: r.required, present_count: r.present }))
        );
      }
      const validEquip = equipEntries.filter((e) => e.equipTypeId);
      if (validEquip.length > 0) {
        await supabase.from("attendance_equipment").insert(
          validEquip.map((e) => ({
            attendance_id: attId, equipment_type_id: e.equipTypeId, contractual_qty: e.contractual,
            available_qty: e.available, damaged_flag: e.damaged, damaged_note: e.note || null,
          }))
        );
      }
      setSubmitting(false);
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
      setSubmitting(false);
    }
  }

  const dateLabel = new Date(date + "T00:00:00").toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });
  const shiftLabel = shift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية";

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-xl overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-100 shrink-0">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-gray-900 text-sm truncate">{siteName}</p>
            <p className="text-[11px] text-gray-400">{shiftLabel} · {dateLabel}</p>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:scale-90">
            <X size={15} strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {step === "checking" && (
            <div className="px-4 pt-4 space-y-2">
              {[1, 2, 3].map((i) => <div key={i} className="bg-gray-50 rounded-2xl h-16 animate-pulse" />)}
            </div>
          )}

          {step === "already" && (
            <div className="px-4 py-8 text-center">
              <p className="text-4xl mb-3">✓</p>
              <p className="text-sm font-bold text-gray-800 mb-1">التمام متسجّل بالفعل لهذه الوردية</p>
              <p className="text-xs text-gray-400">
                الحالة: {existingStatus === "approved" ? "معتمد" : "بانتظار الاعتماد"}
              </p>
            </div>
          )}

          {(step === "form" || step === "review") && error && (
            <div className="mx-4 mt-4 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-center">
              <p className="text-red-600 font-medium text-sm">{error}</p>
            </div>
          )}

          {step === "form" && !error && (
            <>
              <div className="px-4 pt-3 pb-1">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] text-gray-400 font-medium">التغطية الآنية</span>
                  <span className={`text-sm font-black ${coverageTextColor(pct)}`}>{pct}%</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-200 ${barColor(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                </div>
              </div>

              <div className="px-4 pt-3 space-y-2">
                {roleEntries.map((row, i) => {
                  const isTouched = !!touched[i];
                  const mini = coveragePct(row.present, row.required);
                  return (
                    <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-3 flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-gray-800 mb-1.5">{row.role}</p>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all duration-200 ${!isTouched ? "bg-gray-300" : mini === 0 ? "bg-red-400" : mini < 100 ? "bg-amber-400" : "bg-emerald-500"}`}
                            style={{ width: isTouched ? `${Math.min(mini, 100)}%` : "0%" }} />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => {
                          const next = Math.max(0, (isTouched ? row.present : 0) - 1);
                          setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: next } : r));
                          setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                        }} className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">−</button>
                        <TypableCount
                          className={inputStyle(row.present, row.required, isTouched)}
                          display={isTouched ? row.present : row.required === 0 ? 0 : "—"}
                          initial={isTouched ? String(row.present) : ""}
                          max={row.required}
                          onCommit={(n) => {
                            setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: n } : r));
                            setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                          }}
                        />
                        <button type="button" onClick={() => {
                          const next = Math.min(row.required, (isTouched ? row.present : 0) + 1);
                          setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: next } : r));
                          setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                        }} className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">+</button>
                      </div>
                    </div>
                  );
                })}

                {equipEntries.length > 0 && (
                  <>
                    <div className="flex items-center gap-3 mt-3 mb-1 px-1">
                      <div className="flex-1 h-px bg-gray-200" />
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">المعدات</span>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>
                    {equipEntries.map((row, i) => {
                      const mini = coveragePct(row.available, row.contractual);
                      const isTouched = row.available > 0 || row.damaged;
                      return (
                        <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-3">
                          <div className="flex items-center gap-3 mb-2">
                            <div className="flex-1">
                              <p className="text-sm font-bold text-gray-800 mb-1.5">{row.name}</p>
                              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                <div className={`h-full rounded-full transition-all duration-200 ${!isTouched ? "bg-gray-300" : mini === 0 ? "bg-red-400" : mini < 100 ? "bg-amber-400" : "bg-emerald-500"}`}
                                  style={{ width: isTouched ? `${Math.min(mini, 100)}%` : "0%" }} />
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button type="button" onClick={() => {
                                const next = Math.max(0, row.available - 1);
                                setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: next } : r));
                              }} className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">−</button>
                              <TypableCount
                                className={inputStyle(row.available, row.contractual, isTouched)}
                                display={row.available === 0 ? (row.contractual === 0 ? 0 : "—") : row.available}
                                initial={row.available === 0 ? "" : String(row.available)}
                                max={row.contractual}
                                onCommit={(n) => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: n } : r))}
                              />
                              <button type="button" onClick={() => {
                                const next = Math.min(row.contractual, row.available + 1);
                                setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: next } : r));
                              }} className="w-10 h-10 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-lg font-bold flex items-center justify-center active:bg-gray-100">+</button>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button onClick={() => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, damaged: !r.damaged, note: r.damaged ? "" : r.note } : r))}
                              className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${row.damaged ? "bg-orange-50 border-orange-200 text-orange-600" : "border-gray-200 text-gray-400 hover:bg-gray-50"}`}>
                              ⚠️ تالف
                            </button>
                            {row.damaged && (
                              <input value={row.note} onChange={(e) => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, note: e.target.value } : r))}
                                placeholder="وصف التلف..." className="flex-1 text-xs border border-orange-200 bg-orange-50 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-200" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </>
          )}

          {step === "review" && (
            <div className="px-4 pt-4 space-y-3 pb-4">
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-600">إجمالي التغطية</span>
                  <span className={`text-3xl font-black ${coverageTextColor(pct)}`}>{pct}%</span>
                </div>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-3">
                  <div className={`h-full rounded-full ${barColor(pct)}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-blue-50 rounded-xl py-2.5">
                    <p className="text-lg font-black text-blue-700">{totalPresent}</p>
                    <p className="text-[10px] text-blue-400">القوة الموجودة</p>
                  </div>
                  <div className="bg-gray-50 rounded-xl py-2.5">
                    <p className="text-lg font-black text-gray-700">{totalRequired}</p>
                    <p className="text-[10px] text-gray-400">مطلوب</p>
                  </div>
                  <div className={`rounded-xl py-2.5 ${totalShortage > 0 ? "bg-red-50" : "bg-emerald-50"}`}>
                    <p className={`text-lg font-black ${totalShortage > 0 ? "text-red-600" : "text-emerald-600"}`}>{totalShortage}</p>
                    <p className={`text-[10px] ${totalShortage > 0 ? "text-red-400" : "text-emerald-400"}`}>العجز</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
                {roleEntries.map((r, i) => {
                  const shortage = Math.max(0, r.required - r.present);
                  return (
                    <div key={i} className="px-4 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-gray-800">{r.role}</p>
                        <p className="text-[11px] text-gray-400">من {r.required}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`text-xl font-black ${shortage > 0 ? "text-red-600" : "text-emerald-600"}`}>{r.present}</span>
                        {shortage > 0 && <span className="text-[11px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-semibold">عجز {shortage}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                <p className="text-sm font-bold text-gray-800 mb-3">📷 توثيق {requirePhotos && <span className="text-red-500">*</span>}</p>
                <div className="grid grid-cols-2 gap-3">
                  <label className="cursor-pointer">
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleLogbookPhoto} />
                    <div className="aspect-square rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center overflow-hidden bg-gray-50">
                      {uploadingPhoto === "logbook" ? (
                        <span className="text-xs text-gray-400">...</span>
                      ) : logbookPhotoUrl ? (
                        <img src={logbookPhotoUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[11px] text-gray-400 text-center px-2">صورة دفتر التمام</span>
                      )}
                    </div>
                  </label>
                  <label className={`cursor-pointer ${teamPhotoUrls.length >= 3 ? "pointer-events-none opacity-40" : ""}`}>
                    <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleTeamPhoto} />
                    <div className="aspect-square rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center overflow-hidden bg-gray-50">
                      {uploadingPhoto === "team" ? (
                        <span className="text-xs text-gray-400">...</span>
                      ) : teamPhotoUrls.length > 0 ? (
                        <img src={teamPhotoUrls[teamPhotoUrls.length - 1]} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[11px] text-gray-400 text-center px-2">صور الأفراد (حتى 3)</span>
                      )}
                    </div>
                  </label>
                </div>
                {teamPhotoUrls.length > 0 && <p className="text-[10px] text-gray-400 mt-2">{teamPhotoUrls.length}/3 صور أفراد</p>}
              </div>
            </div>
          )}
        </div>

        {step === "form" && !error && (
          <div className="px-4 py-3 border-t border-gray-100 shrink-0" dir="rtl">
            <button onClick={() => setStep("review")} disabled={allZero}
              className={`w-full py-3.5 rounded-2xl text-sm font-bold transition-all ${allZero ? "bg-gray-200 text-gray-400 cursor-not-allowed" : "bg-blue-600 text-white active:scale-[0.98]"}`}>
              {allZero ? "أدخل عدد الحاضرين أولاً" : "مراجعة قبل الإرسال ←"}
            </button>
          </div>
        )}

        {step === "review" && (
          <div className="px-4 py-3 border-t border-gray-100 shrink-0 flex gap-2" dir="rtl">
            <button onClick={() => setStep("form")} className="px-4 py-3 rounded-xl text-sm text-gray-600 border border-gray-200">← رجوع</button>
            {allowInstantApprove ? (
              <>
                <button onClick={() => submit(false)} disabled={submitting}
                  className="flex-1 border border-emerald-200 text-emerald-700 bg-emerald-50 py-3 rounded-xl text-sm font-medium disabled:opacity-50">
                  {submitting ? "..." : "حفظ للمراجعة"}
                </button>
                <button onClick={() => submit(true)} disabled={submitting}
                  className="flex-1 bg-emerald-600 text-white py-3 rounded-xl text-sm font-bold disabled:opacity-50">
                  {submitting ? "..." : "حفظ واعتماد"}
                </button>
              </>
            ) : (
              <button onClick={() => submit(false)} disabled={submitting}
                className="flex-1 bg-blue-600 text-white py-3 rounded-xl text-sm font-bold disabled:opacity-50">
                {submitting ? "..." : "إرسال"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
