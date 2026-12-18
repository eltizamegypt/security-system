"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import { X,RotateCcw } from "lucide-react";

export type RefItem = Record<string, unknown> & {
  id: string;
  code: string;
  name: string;
  name_ar: string;
  status: string;
  display_order?: number;
};

export type ExtraField = {
  key: string;
  label: string;
  type: "text" | "select" | "textarea";
  options?: { value: string; label: string }[];
};

export default function RefCrudSection({
  tableName,
  prefix,
  extraFields = [],
  sectionLabel,
  siteScoped = false,
  fixedSiteId,
}: {
  tableName: string;
  prefix: string;
  extraFields?: ExtraField[];
  sectionLabel?: string;
  siteScoped?: boolean;
  fixedSiteId?: string;
}) {
  const supabase = createClient();
  const [items, setItems] = useState<RefItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<RefItem | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sites, setSites] = useState<{ id: string; name_ar: string }[]>([]);

  useEffect(() => {
    if (!siteScoped || fixedSiteId) return;
    supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar")
      .then(({ data }) => setSites((data as { id: string; name_ar: string }[]) ?? []));
  }, [siteScoped, fixedSiteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async () => {
    setLoading(true);
    let query = supabase.from(tableName).select("*").order("display_order", { ascending: true });
    if (fixedSiteId) query = query.or(`site_id.is.null,site_id.eq.${fixedSiteId}`);
    const { data } = await query;
    setItems((data as RefItem[]) ?? []);
    setLoading(false);
  }, [tableName, fixedSiteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  function blankForm() {
    return Object.fromEntries([
      ["name", ""],
      ["name_ar", ""],
      ...(siteScoped ? [["site_id", fixedSiteId ?? ""]] : []),
      ...extraFields.map((f) => [f.key, ""]),
    ]);
  }

  function openAdd() {
    setEditing(null);
    setForm(blankForm());
    setError("");
    setModal(true);
  }

  function openEdit(item: RefItem) {
    setEditing(item);
    setForm(
      Object.fromEntries([
        ["name", String(item.name ?? "")],
        ["name_ar", String(item.name_ar ?? "")],
        ...(siteScoped ? [["site_id", String(item.site_id ?? "")]] : []),
        ...extraFields.map((f) => [f.key, String(item[f.key] ?? "")]),
      ])
    );
    setError("");
    setModal(true);
  }

  async function save() {
    if (!form.name_ar.trim()) {
      setError("الاسم بالعربية مطلوب");
      return;
    }
    setSaving(true);
    setError("");

    const payload: Record<string, unknown> = {
      name: form.name,
      name_ar: form.name_ar,
      ...(siteScoped ? { site_id: form.site_id || null } : {}),
      ...Object.fromEntries(extraFields.map((f) => [f.key, form[f.key] || null])),
    };

    if (editing) {
      const { error: err } = await supabase
        .from(tableName)
        .update(payload)
        .eq("id", editing.id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const code = await generateCode(supabase, tableName, prefix);
      const { error: err } = await supabase.from(tableName).insert({
        ...payload,
        code,
        display_order: items.length + 1,
        status: "active",
      });
      if (err) { setError(err.message); setSaving(false); return; }
    }

    setSaving(false);
    setModal(false);
    load();
  }

  async function toggleStatus(item: RefItem) {
    await supabase
      .from(tableName)
      .update({ status: item.status === "active" ? "archived" : "active" })
      .eq("id", item.id);
    load();
  }

  return (
    <div>
      {sectionLabel && (
        <h3 className="text-sm font-semibold text-gray-700 mb-3">{sectionLabel}</h3>
      )}

      <div className="flex items-center justify-between mb-3">
        <span className="text-xs text-gray-400">{items.length} عنصر</span>
        <button
          onClick={openAdd}
          className="bg-brand-900 text-white text-xs px-3.5 py-2 rounded-xl hover:bg-brand-700 active:scale-95 transition-all font-medium"
        >
          + إضافة
        </button>
      </div>

      {loading ? (
        <div className="text-center py-10 text-gray-400 text-sm">جاري التحميل...</div>
      ) : items.length === 0 ? (
        <div className="text-center py-10">
          <p className="text-gray-400 text-sm">لا توجد عناصر بعد</p>
          <p className="text-gray-300 text-xs mt-1">اضغط "+ إضافة" لإنشاء أول عنصر</p>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((item) => (
            <button
              key={item.id}
              onClick={() => openEdit(item)}
              className={`group flex items-center gap-2 rounded-full border px-3.5 py-2 text-right transition-colors ${
                item.status === "active"
                  ? "bg-white border-brand-100 hover:border-brand-300"
                  : "bg-gray-50 border-gray-100 opacity-60"
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${item.status === "active" ? "bg-emerald-500" : "bg-gray-300"}`} />
              <span className="text-[13px] font-medium text-brand-900">{item.name_ar}</span>
              {siteScoped && (
                <span className="text-[10px] text-brand-400">
                  {item.site_id ? (fixedSiteId ? "خاص بالموقع" : sites.find((s) => s.id === item.site_id)?.name_ar ?? "—") : "كل المواقع"}
                </span>
              )}
              <span
                onClick={(e) => { e.stopPropagation(); toggleStatus(item); }}
                className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${item.status === "active" ? "text-gray-300 hover:text-red-500" : "text-emerald-500 hover:text-emerald-700"}`}
                title={item.status === "active" ? "أرشفة" : "استعادة"}
              >
                {item.status === "active" ? <X size={12} /> : <RotateCcw size={12} />}
              </span>
            </button>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="font-semibold text-gray-900">
                {editing ? "تعديل العنصر" : "إضافة عنصر جديد"}
              </h3>
              <button
                onClick={() => setModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {error && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
                  {error}
                </p>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  الاسم بالعربية <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.name_ar}
                  onChange={(e) => setForm((f) => ({ ...f, name_ar: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 focus:border-transparent"
                  placeholder="الاسم بالعربية"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  الاسم بالإنجليزية
                </label>
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 focus:border-transparent"
                  placeholder="Name in English"
                  dir="ltr"
                />
              </div>

              {siteScoped && !fixedSiteId && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    الموقع
                  </label>
                  <select
                    value={form.site_id}
                    onChange={(e) => setForm((f) => ({ ...f, site_id: e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white"
                  >
                    <option value="">كل المواقع (عام)</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name_ar}</option>
                    ))}
                  </select>
                  <p className="text-[11px] text-gray-400 mt-1">
                    اتركها "كل المواقع" لو القيمة مشتركة، أو حدد موقع معين لو خاصة بيه.
                  </p>
                </div>
              )}

              {siteScoped && fixedSiteId && (
                <div>
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={form.site_id === fixedSiteId}
                      onChange={(e) => setForm((f) => ({ ...f, site_id: e.target.checked ? fixedSiteId : "" }))}
                      className="w-4 h-4 rounded accent-brand-900"
                    />
                    خاص بهذا الموقع فقط (وإلا هيظهر لكل المواقع)
                  </label>
                </div>
              )}

              {extraFields.map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {field.label}
                  </label>
                  {field.type === "select" ? (
                    <select
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.key]: e.target.value }))
                      }
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white"
                    >
                      <option value="">اختر...</option>
                      {field.options?.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === "textarea" ? (
                    <textarea
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.key]: e.target.value }))
                      }
                      rows={3}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 resize-none"
                    />
                  ) : (
                    <input
                      value={form[field.key]}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.key]: e.target.value }))
                      }
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                    />
                  )}
                </div>
              ))}
            </div>

            <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex gap-2">
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
              >
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
              <button
                onClick={() => setModal(false)}
                aria-label="إلغاء"
                className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"
              >
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
