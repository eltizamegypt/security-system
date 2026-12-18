"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import { Building,X } from "lucide-react";

type OPC = {
  id: string;
  code: string;
  name: string;
  name_ar: string;
  notes: string | null;
  status: string;
};

export default function OperatingCompaniesPage() {
  const supabase = createClient();
  const [items, setItems] = useState<OPC[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<OPC | null>(null);
  const [form, setForm] = useState({ name: "", name_ar: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("operating_companies")
      .select("*")
      .order("created_at", { ascending: false });
    setItems((data as OPC[]) ?? []);
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  function openAdd() {
    setEditing(null);
    setForm({ name: "", name_ar: "", notes: "" });
    setError("");
    setModal(true);
  }

  function openEdit(item: OPC) {
    setEditing(item);
    setForm({ name: item.name, name_ar: item.name_ar, notes: item.notes ?? "" });
    setError("");
    setModal(true);
  }

  async function save() {
    if (!form.name_ar.trim()) { setError("الاسم بالعربية مطلوب"); return; }
    setSaving(true);
    setError("");

    const payload = { name: form.name, name_ar: form.name_ar, notes: form.notes || null };

    if (editing) {
      const { error: err } = await supabase
        .from("operating_companies")
        .update(payload)
        .eq("id", editing.id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const code = await generateCode(supabase, "operating_companies", "OPC");
      const { error: err } = await supabase.from("operating_companies").insert({
        ...payload,
        code,
        status: "active",
      });
      if (err) { setError(err.message); setSaving(false); return; }
    }

    setSaving(false);
    setModal(false);
    load();
  }

  async function toggleStatus(item: OPC) {
    await supabase
      .from("operating_companies")
      .update({ status: item.status === "active" ? "archived" : "active" })
      .eq("id", item.id);
    load();
  }

  const active = items.filter((i) => i.status === "active");
  const archived = items.filter((i) => i.status === "archived");

  return (
    <div>
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">شركات التشغيل</h1>
          <p className="text-xs text-gray-500 mt-0.5">{active.length} شركة نشطة</p>
        </div>
        <button
          onClick={openAdd}
          className="bg-brand-900 text-white text-sm px-4 py-2 rounded-xl hover:bg-brand-700 active:scale-95 transition-all font-medium"
        >
          + إضافة
        </button>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400 text-sm">جاري التحميل...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-16">
          <Building size={40} className="mx-auto mb-3 text-brand-200" />
          <p className="text-gray-500 font-medium">لا توجد شركات تشغيل بعد</p>
          <p className="text-gray-400 text-sm mt-1">أضف أول شركة تشغيل للبدء</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {active.map((item) => (
              <OpcCard key={item.id} item={item} onEdit={openEdit} onToggle={toggleStatus} />
            ))}
          </div>
          {archived.length > 0 && (
            <div className="mt-6">
              <p className="text-xs text-gray-400 font-medium mb-2">مؤرشف ({archived.length})</p>
              <div className="space-y-2 opacity-60">
                {archived.map((item) => (
                  <OpcCard key={item.id} item={item} onEdit={openEdit} onToggle={toggleStatus} />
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
              <h3 className="font-semibold text-gray-900">
                {editing ? "تعديل شركة التشغيل" : "إضافة شركة تشغيل"}
              </h3>
              <button onClick={() => setModal(false)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <div className="px-5 py-4 space-y-4 flex-1 overflow-y-auto">
              {error && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  الاسم بالعربية <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.name_ar}
                  onChange={(e) => setForm((f) => ({ ...f, name_ar: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                  placeholder="اسم الشركة بالعربية"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">الاسم بالإنجليزية</label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                  placeholder="Company name in English"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">ملاحظات</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={2}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 resize-none"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t bg-gray-50 flex gap-2 shrink-0">
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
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

function OpcCard({
  item,
  onEdit,
  onToggle,
}: {
  item: OPC;
  onEdit: (i: OPC) => void;
  onToggle: (i: OPC) => void;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex items-center gap-3 shadow-sm">
      <span className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center shrink-0 text-xs font-bold">
        {item.name_ar.slice(0, 2)}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-[11px] font-mono bg-brand-50 text-brand-900 px-1.5 py-0.5 rounded border border-brand-100">
            {item.code}
          </span>
        </div>
        <p className="text-sm font-medium text-gray-800">{item.name_ar}</p>
        {item.name && <p className="text-xs text-gray-400">{item.name}</p>}
      </div>
      <div className="flex gap-1 shrink-0">
        <button
          onClick={() => onEdit(item)}
          className="text-xs text-brand-900 hover:text-brand-800 px-2 py-1.5 rounded-lg hover:bg-brand-50"
        >
          تعديل
        </button>
        <button
          onClick={() => onToggle(item)}
          className={`text-xs px-2 py-1.5 rounded-lg ${
            item.status === "active"
              ? "text-red-500 hover:bg-red-50"
              : "text-emerald-600 hover:bg-emerald-50"
          }`}
        >
          {item.status === "active" ? "أرشفة" : "استعادة"}
        </button>
      </div>
    </div>
  );
}
