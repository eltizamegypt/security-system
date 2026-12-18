"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import LogoTool from "@/components/foundation/LogoTool";
import { Tag,X } from "lucide-react";

type BrandLogo = {
  id: string;
  name: string;
  logo_url: string;
  logo_dark_bg?: boolean;
  display_order: number;
  status: "active" | "archived";
};

const INPUT = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300";

export default function BrandLogosPage() {
  const supabase = createClient();
  const [items, setItems] = useState<BrandLogo[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<BrandLogo | null>(null);
  const [form, setForm] = useState({ name: "", display_order: "0" });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoWhite, setLogoWhite] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("insight_brand_logos").select("*").order("display_order");
    setItems((data as BrandLogo[]) ?? []);
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  function openAdd() {
    setEditing(null);
    setForm({ name: "", display_order: String(items.length) });
    setLogoUrl(null);
    setLogoWhite(true);
    setError("");
    setModal(true);
  }
  function openEdit(item: BrandLogo) {
    setEditing(item);
    setForm({ name: item.name, display_order: String(item.display_order) });
    setLogoUrl(item.logo_url);
    setLogoWhite(item.logo_dark_bg ?? true);
    setError("");
    setModal(true);
  }

  async function save() {
    if (!form.name.trim()) { setError("الاسم مطلوب"); return; }
    if (!logoUrl) { setError("ارفع لوجو الأول"); return; }
    setSaving(true);
    setError("");
    const payload = {
      name: form.name.trim(),
      logo_url: logoUrl,
      logo_dark_bg: logoWhite,
      display_order: parseInt(form.display_order) || 0,
    };
    if (editing) {
      const { error: err } = await supabase.from("insight_brand_logos").update({ ...payload, updated_at: new Date().toISOString() }).eq("id", editing.id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      const { error: err } = await supabase.from("insight_brand_logos").insert({ ...payload, status: "active", created_by: me?.id ?? null });
      if (err) { setError(err.message); setSaving(false); return; }
    }
    setSaving(false);
    setModal(false);
    load();
  }

  async function toggleStatus(item: BrandLogo) {
    await supabase.from("insight_brand_logos").update({ status: item.status === "active" ? "archived" : "active" }).eq("id", item.id);
    load();
  }

  const active = items.filter((i) => i.status === "active");
  const archived = items.filter((i) => i.status === "archived");

  return (
    <div>
      <div className="flex items-start justify-between mb-1">
        <h1 className="text-lg font-bold text-brand-900">براندات شريط الشركاء</h1>
        <button onClick={openAdd} className="bg-brand-900 text-white text-sm px-4 py-2 rounded-xl hover:bg-brand-700 active:scale-95 font-medium">
          + إضافة
        </button>
      </div>
      <p className="text-[12px] text-gray-500 mb-4">{active.length} براند نشط — بيتعرضوا مع شركاء التطوير في شريط الإنسايتس (Scale). اللوجو لازم يكون أبيض بخلفية شفافة (زي شعارات العملاء بالظبط).</p>

      {loading ? (
        <div className="text-center py-16 text-gray-400 text-sm">جاري التحميل...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-16">
          <Tag size={40} className="mx-auto mb-3 text-brand-200" />
          <p className="text-gray-500 font-medium">لسه مفيش براندات مضافة</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {active.map((item) => (
              <button key={item.id} onClick={() => openEdit(item)} className="text-right bg-brand-900 rounded-xl border border-gray-100 p-3 shadow-sm flex flex-col items-center gap-2">
                <img src={item.logo_url} alt={item.name} className="h-8 w-auto object-contain" />
                <p className="text-[11px] font-medium text-white/80 truncate w-full text-center">{item.name}</p>
              </button>
            ))}
          </div>
          {archived.length > 0 && (
            <div className="mt-6">
              <p className="text-xs text-gray-400 font-medium mb-2">مؤرشف ({archived.length})</p>
              <div className="grid grid-cols-2 gap-2 opacity-60">
                {archived.map((item) => (
                  <button key={item.id} onClick={() => openEdit(item)} className="text-right bg-brand-900 rounded-xl border border-gray-100 p-3 shadow-sm flex flex-col items-center gap-2">
                    <img src={item.logo_url} alt={item.name} className="h-8 w-auto object-contain" />
                    <p className="text-[11px] font-medium text-white/80 truncate w-full text-center">{item.name}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {modal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl flex flex-col shadow-xl max-h-[88vh] sm:max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-4 border-b shrink-0">
              <h3 className="font-semibold text-gray-900">{editing ? "تعديل براند" : "إضافة براند"}</h3>
              <button onClick={() => setModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-4 flex-1 overflow-y-auto">
              {error && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">اللوجو <span className="text-red-500">*</span></label>
                <LogoTool supabase={supabase} value={logoUrl} white={logoWhite} folder="brands/"
                  onChange={(url, w) => { setLogoUrl(url); setLogoWhite(w); }} onError={setError} />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">الاسم <span className="text-red-500">*</span></label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className={INPUT} placeholder="مثال: Volkswagen" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">ترتيب العرض</label>
                <input type="number" value={form.display_order} onChange={(e) => setForm((f) => ({ ...f, display_order: e.target.value }))} className={INPUT} />
              </div>
            </div>
            <div className="px-5 py-3 border-t bg-gray-50 flex gap-2 shrink-0">
              <button onClick={save} disabled={saving || uploading} className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
              {editing && (
                <button
                  onClick={() => toggleStatus(editing)}
                  className={`px-4 rounded-xl text-sm font-medium ${editing.status === "active" ? "bg-red-50 text-red-500" : "bg-emerald-50 text-emerald-600"}`}
                >
                  {editing.status === "active" ? "أرشفة" : "استعادة"}
                </button>
              )}
              <button onClick={() => setModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0">
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
