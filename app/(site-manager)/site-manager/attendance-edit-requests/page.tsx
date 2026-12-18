"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import HelpTip from "@/components/ui/HelpTip";
import { FileEdit } from "lucide-react";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

type ReqRow = {
  id: string;
  code: string;
  attendance_id: string;
  reason: string;
  status: "pending" | "fulfilled" | "cancelled";
  created_at: string;
  fulfillment_note: string | null;
  attendance: {
    code: string;
    operational_date: string;
    sites: { name_ar: string } | null;
    shifts: { code: string } | null;
  } | null;
};

type LineRow = { id: string; required_count: number; present_count: number; ref_manpower_roles: { name_ar: string } | null };

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });
}
function shiftLabel(code?: string) {
  return code === "SHF-NIGHT" ? "🌙 الوردية الليلية" : "☀️ الوردية النهارية";
}

export default function AttendanceEditRequestsPage() {
  const supabase = createClient();
  const [requests, setRequests] = useState<ReqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ReqRow | null>(null);
  const [lines, setLines] = useState<LineRow[]>([]);
  const [loadingLines, setLoadingLines] = useState(false);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("attendance_edit_requests")
      .select("id, code, attendance_id, reason, status, created_at, fulfillment_note, attendance(code, operational_date, sites(name_ar), shifts(code))")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    setRequests((data ?? []) as unknown as ReqRow[]);
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  useLiveRefresh({
    name: "sm-edit-requests",
    tables: ["attendance_edit_requests"],
    onRefresh: () => load(),
  });

  async function openRequest(req: ReqRow) {
    setSelected(req);
    setNote("");
    setError("");
    setLoadingLines(true);
    const { data } = await supabase
      .from("attendance_lines")
      .select("id, required_count, present_count, ref_manpower_roles(name_ar)")
      .eq("attendance_id", req.attendance_id);
    setLines((data ?? []) as unknown as LineRow[]);
    setLoadingLines(false);
  }

  async function saveAndFulfil() {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      for (const l of lines) {
        await supabase.from("attendance_lines").update({ present_count: l.present_count }).eq("id", l.id);
      }
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
      const { error: err } = await supabase
        .from("attendance_edit_requests")
        .update({ status: "fulfilled", fulfilled_by: meRow?.id ?? null, fulfilled_at: new Date().toISOString(), fulfillment_note: note || null })
        .eq("id", selected.id);
      if (err) { setError(err.message); setSaving(false); return; }
      await supabase.from("attendance").update({ updated_at: new Date().toISOString() }).eq("id", selected.attendance_id);
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setSaving(false);
  }

  if (selected) {
    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 pb-28">
        <div className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm px-4 py-3 flex items-center gap-2">
          <button onClick={() => setSelected(null)} className="w-9 h-9 flex items-center justify-center text-purple-600 text-2xl rounded-xl hover:bg-purple-50">‹</button>
          <div>
            <p className="font-bold text-gray-900 text-sm">{selected.attendance?.sites?.name_ar}</p>
            <p className="text-[11px] text-gray-400">{shiftLabel(selected.attendance?.shifts?.code)} · {selected.attendance && fmtDate(selected.attendance.operational_date)}</p>
          </div>
        </div>

        <div className="px-4 pt-4 space-y-3">
          <div className="bg-purple-50 border border-purple-100 rounded-2xl px-4 py-3">
            <p className="text-[11px] font-bold text-purple-700 mb-1">سبب طلب الإدارة العليا</p>
            <p className="text-sm text-purple-900">{selected.reason}</p>
          </div>

          {loadingLines ? (
            <div className="bg-white rounded-2xl h-32 animate-pulse border border-gray-100" />
          ) : (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
              {lines.map((l, i) => (
                <div key={l.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1">
                    <p className="text-sm font-medium text-gray-800">{l.ref_manpower_roles?.name_ar ?? "—"}</p>
                    <p className="text-[11px] text-gray-400">مطلوب: {l.required_count}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setLines((p) => p.map((x, j) => j === i ? { ...x, present_count: Math.max(0, x.present_count - 1) } : x))}
                      className="w-8 h-8 bg-gray-50 border border-gray-200 rounded-lg font-bold flex items-center justify-center">−</button>
                    <span className="w-8 text-center text-lg font-black text-gray-900">{l.present_count}</span>
                    <button onClick={() => setLines((p) => p.map((x, j) => j === i ? { ...x, present_count: x.present_count + 1 } : x))}
                      className="w-8 h-8 bg-gray-50 border border-gray-200 rounded-lg font-bold flex items-center justify-center">+</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <label className="block text-xs font-medium text-gray-600 mb-1.5">ملاحظة عند التنفيذ (اختياري)</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: صححت الرقم حسب الإكسيل الرسمي..."
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm h-20 resize-none focus:outline-none focus:ring-2 focus:ring-purple-200" />
          </div>
        </div>

        <div className="fixed bottom-[34px] inset-x-0 z-30 bg-white border-t border-gray-100 px-4 pt-3 pb-4" dir="rtl">
          {error && <div className="mb-3 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-xs text-red-700">⚠️ {error}</div>}
          <button onClick={saveAndFulfil} disabled={saving}
            className="w-full bg-purple-600 hover:bg-purple-500 text-white rounded-2xl py-3.5 text-sm font-bold disabled:opacity-60">
            {saving ? "جارٍ الحفظ..." : "✓ حفظ التعديل وإغلاق الطلب"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="px-4 pt-4 pb-24">
      <div className="flex items-center gap-1.5 mb-4">
        <FileEdit size={18} className="text-purple-600" />
        <h1 className="text-lg font-bold text-gray-900">طلبات التعديل</h1>
        <HelpTip
          title="طلبات التعديل — إزاي تشتغل؟"
          items={[
            { label: "إيه القسم ده", desc: "هنا بس تعديلات على سجلات تمام قديمة معتمدة، بطلب رسمي من الإدارة العليا — مش المراجعة اليومية العادية.", color: "gray" },
            { label: "طلب جديد", desc: "الإدارة العليا لقت رقم غلط في سجل قديم وطلبت تصحيحه، مع سبب مكتوب.", color: "amber" },
            { label: "✓ حفظ التعديل وإغلاق الطلب", desc: "تعدّل الأرقام الصح وتقفل الطلب — يختفي من هنا فورًا.", color: "emerald" },
          ]}
        />
      </div>

      {loading ? (
        <div className="space-y-3">{[1,2].map((i) => <div key={i} className="bg-white rounded-2xl h-20 animate-pulse border border-gray-100" />)}</div>
      ) : requests.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-4xl mb-2">✓</p>
          <p className="text-sm">مفيش طلبات تعديل معلّقة حاليًا</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => (
            <button key={r.id} onClick={() => openRequest(r)}
              className="w-full bg-white rounded-2xl border border-purple-100 shadow-sm px-4 py-3.5 text-right hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div>
                  <p className="font-bold text-gray-900 text-sm">{r.attendance?.sites?.name_ar ?? "—"}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    {shiftLabel(r.attendance?.shifts?.code)} · {r.attendance && fmtDate(r.attendance.operational_date)}
                  </p>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-purple-100 text-purple-700 shrink-0">طلب جديد</span>
              </div>
              <p className="text-xs text-gray-600 bg-gray-50 rounded-lg px-2.5 py-1.5 mt-2">{r.reason}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
