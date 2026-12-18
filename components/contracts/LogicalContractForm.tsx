"use client";

import { useRef,useState } from "react";
import { Eye,Paperclip } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadContractAttachment } from "@/lib/utils/contractAttachment";
import { BigButton,ErrorNote,Field,INPUT } from "@/components/foundation/site-wizard/WizardBits";

export type LogicalContract = {
  id: string;
  client_id: string;
  operating_company_id: string;
  name: string | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  notes: string | null;
  contract_value: number | null;
  amount_due_from_client: number | null;
  amount_due_to_operator: number | null;
  attachment_url: string | null;
};

type NumKey = "contract_value" | "amount_due_from_client" | "amount_due_to_operator";

export default function LogicalContractForm({
  lc,
  onSaved,
  compact = false,
  usage = false,
}: {
  lc: LogicalContract;
  onSaved: (updated: Partial<LogicalContract>) => void;
  compact?: boolean;
  usage?: boolean;
}) {
  const supabase = createClient();
  const [form, setForm] = useState<Partial<LogicalContract>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [savedNote, setSavedNote] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function field<K extends keyof LogicalContract>(key: K): LogicalContract[K] {
    return (form[key] !== undefined ? form[key] : lc[key]) as LogicalContract[K];
  }
  function setField<K extends keyof LogicalContract>(key: K, value: LogicalContract[K]) {
    setSavedNote(false);
    setForm((prev) => ({ ...prev, [key]: value }));
  }
  const numInput = (key: NumKey) => (
    <input
      type="number" inputMode="decimal" dir="ltr" placeholder="0" className={INPUT}
      value={field(key) ?? ""}
      onChange={(e) => setField(key, e.target.value === "" ? null : Number(e.target.value))}
    />
  );

  async function save() {
    const start = field("start_date");
    const end = field("end_date");
    if (start && end && end < start) { setError("تاريخ النهاية قبل البداية"); return; }
    setSaving(true); setError("");
    const payload = {
      name: field("name")?.trim() || null,
      start_date: start || null,
      end_date: end || null,
      contract_value: field("contract_value") ?? null,
      amount_due_from_client: field("amount_due_from_client") ?? null,
      amount_due_to_operator: field("amount_due_to_operator") ?? null,
      notes: field("notes") || null,
      updated_at: new Date().toISOString(),
    };
    const { error: err } = await supabase.from("logical_contracts").update(payload).eq("id", lc.id);
    setSaving(false);
    if (err) { setError(err.message || "تعذّر الحفظ"); return; }
    setForm({});
    setSavedNote(true);
    onSaved(payload);
  }

  async function uploadAttachment(file: File) {
    setUploading(true); setError("");
    const r = await uploadContractAttachment(supabase, lc.id, file);
    setUploading(false);
    if (r.error || !r.url) { setError(r.error || "تعذّر رفع الملف"); return; }
    onSaved({ attachment_url: r.url });
  }

  const dirty = Object.keys(form).length > 0;
  const attachmentUrl = field("attachment_url");

  return (
    <div className="space-y-4">
      <Field label="اسم العقد" shownIn={usage ? ["Insights › Contracts", "العقود"] : undefined} hint="اكتب اسمًا إذا كان للعميل أكثر من عقد، مثل: Automotive">
        <input value={field("name") ?? ""} onChange={(e) => setField("name", e.target.value)} className={INPUT} />
      </Field>

      {!compact && <div className="grid grid-cols-2 gap-3">
        <Field label="بداية العقد" shownIn={usage ? ["العقود"] : undefined}>
          <input type="date" value={field("start_date") ?? ""} onChange={(e) => setField("start_date", e.target.value)} className={INPUT} />
        </Field>
        <Field label="نهاية العقد" shownIn={usage ? ["العقود"] : undefined}>
          <input type="date" value={field("end_date") ?? ""} onChange={(e) => setField("end_date", e.target.value)} className={INPUT} />
        </Field>
      </div>}

      <Field label="قيمة العقد" shownIn={usage ? ["العقود"] : undefined}>{numInput("contract_value")}</Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="مستحق من العميل" shownIn={usage ? ["العقود"] : undefined}>{numInput("amount_due_from_client")}</Field>
        <Field label="مستحق لشركة التشغيل" shownIn={usage ? ["العقود"] : undefined}>{numInput("amount_due_to_operator")}</Field>
      </div>

      {!compact && <Field label="ملاحظات">
        <textarea value={field("notes") ?? ""} onChange={(e) => setField("notes", e.target.value)} rows={2} className={INPUT + " resize-none"} />
      </Field>}

      <Field label="ملف العقد" shownIn={usage ? ["Insights › Contracts", "العقود"] : undefined} hint="صورة أو PDF">
        <input
          ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAttachment(f); e.target.value = ""; }}
        />
        <div className="flex gap-2">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}
            className="flex-1 flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-2xl py-3 text-sm font-bold text-gray-600 active:scale-95 disabled:opacity-50">
            <Paperclip size={16} /> {uploading ? "جارٍ الرفع..." : attachmentUrl ? "استبدال الملف" : "رفع الملف"}
          </button>
          {attachmentUrl && (
            <a href={attachmentUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 bg-brand-sky-soft text-brand-sky-dark rounded-2xl px-4 text-sm font-bold">
              <Eye size={16} /> عرض
            </a>
          )}
        </div>
      </Field>

      <ErrorNote text={error} />
      {savedNote && !dirty && <p className="text-sm bg-emerald-50 text-emerald-700 rounded-xl px-4 py-2.5 font-medium">تم الحفظ</p>}
      {dirty && <BigButton onClick={save} disabled={saving}>{saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}</BigButton>}
    </div>
  );
}
