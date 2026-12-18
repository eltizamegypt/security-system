"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import { X,Target } from "lucide-react";
import { HelpButton } from "./DeploymentPointsHelp";

type PointType = { id: string; name_ar: string };
type DeploymentPoint = {
  id: string; code: string; site_id: string; name: string; point_type: string | null;
  scan_tag: string | null; geo_lat: number | null; geo_lng: number | null; status: string;
};

export default function DeploymentPointsEditor({ siteId }: { siteId: string; siteName?: string }) {
  const supabase = createClient();
  const [pointTypes, setPointTypes] = useState<PointType[]>([]);
  const [points, setPoints] = useState<DeploymentPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<DeploymentPoint | null>(null);
  const [form, setForm] = useState({ name: "", point_type: "", scan_tag: "", geo_lat: "", geo_lng: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [typesRes, pointsRes] = await Promise.all([
      supabase.from("ref_deployment_point_types").select("id, name_ar").eq("status", "active").order("display_order"),
      supabase.from("deployment_points").select("*").eq("site_id", siteId).order("code"),
    ]);
    setPointTypes((typesRes.data as PointType[]) ?? []);
    setPoints((pointsRes.data as DeploymentPoint[]) ?? []);
    setLoading(false);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  function openAdd() { setEditing(null); setForm({ name: "", point_type: "", scan_tag: "", geo_lat: "", geo_lng: "" }); setError(""); setModal(true); }
  function openEdit(p: DeploymentPoint) {
    setEditing(p);
    setForm({ name: p.name, point_type: p.point_type ?? "", scan_tag: p.scan_tag ?? "", geo_lat: p.geo_lat?.toString() ?? "", geo_lng: p.geo_lng?.toString() ?? "" });
    setError(""); setModal(true);
  }
  async function save() {
    if (!form.name.trim()) { setError("اسم النقطة مطلوب"); return; }
    setSaving(true); setError("");
    const payload: Record<string, unknown> = {
      name: form.name, point_type: form.point_type || null, scan_tag: form.scan_tag || null,
      geo_lat: form.geo_lat ? parseFloat(form.geo_lat) : null, geo_lng: form.geo_lng ? parseFloat(form.geo_lng) : null,
    };
    if (editing) {
      const { error: err } = await supabase.from("deployment_points").update(payload).eq("id", editing.id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const code = await generateCode(supabase, "deployment_points", "DPT");
      const { error: err } = await supabase.from("deployment_points").insert({ ...payload, code, site_id: siteId, status: "active" });
      if (err) { setError(err.message); setSaving(false); return; }
    }
    setSaving(false); setModal(false); load();
  }
  async function toggleStatus(p: DeploymentPoint) {
    await supabase.from("deployment_points").update({ status: p.status === "active" ? "archived" : "active" }).eq("id", p.id);
    load();
  }

  const typeMap = Object.fromEntries(pointTypes.map((t) => [t.id, t.name_ar]));
  const active = points.filter((p) => p.status === "active");

  return (
    <div>
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-500">{active.length} نقطة نشطة</span>
          <HelpButton />
        </div>
        <button onClick={openAdd} className="bg-brand-900 text-white text-sm px-4 py-2 rounded-xl hover:bg-brand-700 font-medium">+ إضافة نقطة</button>
      </div>
      {loading ? (
        <div className="text-center py-10 text-gray-400 text-sm">جاري التحميل...</div>
      ) : points.length === 0 ? (
        <div className="text-center py-10">
          <Target size={36} className="mx-auto mb-2 text-brand-200" />
          <p className="text-sm text-gray-400">لا توجد نقاط انتشار لهذا الموقع</p>
        </div>
      ) : (
        <div className="space-y-2">
          {points.map((p) => (
            <div key={p.id} className={`bg-white rounded-xl border px-4 py-3 flex items-start gap-3 shadow-sm ${p.status === "archived" ? "border-gray-100 opacity-60" : "border-gray-100"}`}>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                  <span className="text-[11px] font-mono bg-brand-50 text-brand-900 px-1.5 py-0.5 rounded border border-brand-100">{p.code}</span>
                  {p.point_type && <span className="text-[11px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">{typeMap[p.point_type] ?? p.point_type}</span>}
                </div>
                <p className="text-sm font-medium text-gray-800">{p.name}</p>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => openEdit(p)} className="text-xs text-brand-900 hover:bg-brand-50 px-2 py-1.5 rounded-lg">تعديل</button>
                <button onClick={() => toggleStatus(p)} className={`text-xs px-2 py-1.5 rounded-lg ${p.status === "active" ? "text-red-500 hover:bg-red-50" : "text-emerald-600 hover:bg-emerald-50"}`}>
                  {p.status === "active" ? "أرشفة" : "استعادة"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-semibold text-gray-900">{editing ? "تعديل نقطة الانتشار" : "إضافة نقطة انتشار"}</h3>
              <button onClick={() => setModal(false)} className="text-gray-400"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">اسم النقطة <span className="text-red-500">*</span></label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={INPUT} placeholder="مثال: البوابة الرئيسية" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">نوع النقطة</label>
                <select value={form.point_type} onChange={(e) => setForm((f) => ({ ...f, point_type: e.target.value }))} className={INPUT}>
                  <option value="">اختر...</option>
                  {pointTypes.map((t) => <option key={t.id} value={t.id}>{t.name_ar}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">كود المسح (QR / NFC)</label>
                <input value={form.scan_tag} onChange={(e) => setForm((f) => ({ ...f, scan_tag: e.target.value }))} className={INPUT + " font-mono"} dir="ltr" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">خط العرض</label>
                  <input type="number" step="any" value={form.geo_lat} onChange={(e) => setForm((f) => ({ ...f, geo_lat: e.target.value }))} className={INPUT} dir="ltr" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">خط الطول</label>
                  <input type="number" step="any" value={form.geo_lng} onChange={(e) => setForm((f) => ({ ...f, geo_lng: e.target.value }))} className={INPUT} dir="ltr" />
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t bg-gray-50 flex gap-2">
              <button onClick={save} disabled={saving} className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
              <button onClick={() => setModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"><X size={16} className="text-white" strokeWidth={2.5} /></button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const INPUT = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white";
