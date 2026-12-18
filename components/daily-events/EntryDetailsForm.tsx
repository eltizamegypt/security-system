"use client";

import { useState,useEffect,useCallback } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
fetchSiteReportCategoryDefault,
fetchCategoryDefaultOptionsFor,
resolveAutoFillDefaults,
fetchCategoryFields,
EMPTY_CATEGORY_OPTIONS,
type DailyReportEntry,
type ReportCategory,
type SiteReportCategoryDefault,
type CategoryOptionsByField,
} from "@/lib/utils/dailyEvents";
import { fetchActiveOperators,type SiteOperator } from "@/lib/utils/siteOperators";
import { ComboField } from "@/components/incidents/IncidentForm";

type Person = { id: string; full_name_ar: string };

export type EntryDetailsPatch = {
  id: string;
  responsibility_text: string | null;
  action_taken: string | null;
  reporter_id: string | null;
  operator_id: string | null;
  reporter_text: string | null;
  receiver_id: string | null;
  receiver_text: string | null;
};

export default function EntryDetailsForm({
  entry,
  siteId,
  category,
  onCancel,
  onSaved,
}: {
  entry: DailyReportEntry;
  siteId: string;
  category: ReportCategory;
  onCancel: () => void;
  onSaved: (patch: EntryDetailsPatch) => void;
}) {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fieldKeys, setFieldKeys] = useState<Set<string>>(new Set());
  const [catConfig, setCatConfig] = useState<SiteReportCategoryDefault | null>(null);
  const [catOptions, setCatOptions] = useState<CategoryOptionsByField>(EMPTY_CATEGORY_OPTIONS);
  const [operators, setOperators] = useState<SiteOperator[]>([]);
  const [siteUsers, setSiteUsers] = useState<Person[]>([]);

  const [reporterId, setReporterId] = useState<string | null>(entry.reporter_id ?? null);
  const [operatorId, setOperatorId] = useState<string | null>(entry.operator_id ?? null);
  const [reporterText, setReporterText] = useState(entry.reporter_text ?? "");
  const [receiverId, setReceiverId] = useState<string | null>(entry.receiver_id ?? null);
  const [receiverText, setReceiverText] = useState(entry.receiver_text ?? "");
  const [responsibilityText, setResponsibilityText] = useState(entry.responsibility_text ?? "");
  const [actionTaken, setActionTaken] = useState(entry.action_taken ?? "");
  const [reporterQuery, setReporterQuery] = useState("");
  const [receiverQuery, setReceiverQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [fields, def, opts, ops, assignRes] = await Promise.all([
      fetchCategoryFields(supabase, category.id),
      fetchSiteReportCategoryDefault(supabase, siteId, category.id),
      fetchCategoryDefaultOptionsFor(supabase, siteId, category.id),
      fetchActiveOperators(supabase, siteId),
      supabase.from("user_site_assignments").select("users(id, full_name_ar)").eq("site_id", siteId).eq("status", "active"),
    ]);
    setFieldKeys(new Set(fields.map((f) => f.field_key)));
    setCatConfig(def);
    setCatOptions(opts);
    setOperators(ops);
    type AssignRow = { users: Person | null };
    const people = ((assignRes.data ?? []) as unknown as AssignRow[]).map((a) => a.users).filter((u): u is Person => !!u);
    setSiteUsers(people);

    const auto = resolveAutoFillDefaults(def);
    if (!entry.responsibility_text && auto.responsibility_text) setResponsibilityText(auto.responsibility_text);
    if (!entry.action_taken && auto.action_taken) setActionTaken(auto.action_taken);
    const entryHasReporter = !!(entry.reporter_id || entry.operator_id || entry.reporter_text);
    if (!entryHasReporter) {
      if (auto.operator_id) { setOperatorId(auto.operator_id); setReporterId(null); }
      else if (auto.reporter_id) { setReporterId(auto.reporter_id); setOperatorId(null); }
      else if (auto.reporter_text) setReporterText(auto.reporter_text);
    }
    if (!entry.receiver_id && !entry.receiver_text) {
      if (auto.receiver_id) setReceiverId(auto.receiver_id);
      else if (auto.receiver_text) setReceiverText(auto.receiver_text);
    }
    setLoading(false);
  }, [siteId, category.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    setSaving(true);
    const patch: EntryDetailsPatch = {
      id: entry.id,
      responsibility_text: null, action_taken: null,
      reporter_id: null, operator_id: null, reporter_text: null,
      receiver_id: null, receiver_text: null,
    };
    const dbPatch: Record<string, unknown> = {};
    if ((catConfig?.reporter_mode ?? "account") === "account") {
      patch.operator_id = operatorId || null;
      patch.reporter_id = reporterId || null;
      dbPatch.operator_id = patch.operator_id;
      dbPatch.reporter_id = patch.reporter_id;
      dbPatch.reporter_text = null;
    } else {
      const newReporterText = reporterText.trim() || null;
      patch.reporter_text = newReporterText;
      dbPatch.reporter_text = newReporterText;
      if (newReporterText || entry.reporter_text) { dbPatch.operator_id = null; dbPatch.reporter_id = null; }
    }
    if ((catConfig?.receiver_mode ?? "account") === "account") {
      patch.receiver_id = receiverId || null;
      dbPatch.receiver_id = patch.receiver_id;
      dbPatch.receiver_text = null;
    } else {
      const newReceiverText = receiverText.trim() || null;
      patch.receiver_text = newReceiverText;
      dbPatch.receiver_text = newReceiverText;
      if (newReceiverText || entry.receiver_text) dbPatch.receiver_id = null;
    }
    {
      const newResponsibilityText = responsibilityText.trim() || null;
      patch.responsibility_text = newResponsibilityText;
      dbPatch.responsibility_text = newResponsibilityText;
      if (newResponsibilityText || entry.responsibility_text) dbPatch.responsibility_id = null;
    }
    patch.action_taken = actionTaken.trim() || null;
    dbPatch.action_taken = patch.action_taken;

    await supabase.from("daily_report_entries").update(dbPatch).eq("id", entry.id);
    setSaving(false);
    onSaved(patch);
  }

  const showResponsibility = fieldKeys.has("sys_responsibility");
  const showAction = fieldKeys.has("sys_action");
  const showReporter = fieldKeys.has("sys_reporter");
  const showReceiver = fieldKeys.has("sys_receiver");
  const reporterMode = catConfig?.reporter_mode ?? "account";
  const receiverMode = catConfig?.receiver_mode ?? "account";
  const responsibilityMode = catConfig?.responsibility_mode ?? "fixed";
  const actionMode = catConfig?.action_mode ?? "fixed";

  const reporterOptions = [
    ...operators.map((o) => ({ id: o.id, name: o.full_name })),
    ...siteUsers.map((u) => ({ id: u.id, name: u.full_name_ar })),
  ];
  const reporterValue = operatorId
    ? (operators.find((o) => o.id === operatorId)?.full_name ?? "")
    : reporterId
      ? (siteUsers.find((u) => u.id === reporterId)?.full_name_ar ?? "")
      : reporterQuery;
  const receiverOptions = siteUsers.map((u) => ({ id: u.id, name: u.full_name_ar }));
  const receiverValue = receiverId ? (siteUsers.find((u) => u.id === receiverId)?.full_name_ar ?? "") : receiverQuery;

  if (loading) {
    return <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>;
  }

  if (!showResponsibility && !showAction && !showReporter && !showReceiver) {
    return (
      <div className="text-center py-6">
        <p className="text-sm text-gray-400 mb-3">الشيت ده مفيهوش أي من الحقول دي.</p>
        <button onClick={onCancel} aria-label="إلغاء" className="w-8 h-8 mx-auto rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all">
          <X size={14} className="text-white" strokeWidth={2.5} />
        </button>
      </div>
    );
  }

  return (
    <div dir="rtl" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5">
      <p className="text-sm font-bold text-gray-900 mb-3">تفاصيل الحدث — {category.name_ar}</p>

      {showResponsibility && (
        <div className="mb-3">
          <label className="block text-xs text-gray-500 mb-1.5">المسئولية</label>
          {responsibilityMode === "fixed" ? (
            <input value={responsibilityText} onChange={(e) => setResponsibilityText(e.target.value)} placeholder="—" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white" />
          ) : (
            <select value={responsibilityText} onChange={(e) => setResponsibilityText(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white">
              <option value="">—</option>
              {catOptions.responsibility.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          )}
        </div>
      )}

      {showAction && (
        <div className="mb-3">
          <label className="block text-xs text-gray-500 mb-1.5">الإجراء المتخذ</label>
          {actionMode === "fixed" ? (
            <input value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} placeholder="—" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white" />
          ) : (
            <select value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white">
              <option value="">—</option>
              {catOptions.action.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          )}
        </div>
      )}

      {showReporter && (
        <div className="mb-3">
          {reporterMode === "account" ? (
            <ComboField
              label="المبلغ"
              value={reporterValue}
              onChange={(v) => { setReporterQuery(v); setOperatorId(null); setReporterId(null); }}
              onSelectOption={(id) => {
                if (operators.some((o) => o.id === id)) { setOperatorId(id); setReporterId(null); }
                else { setReporterId(id); setOperatorId(null); }
              }}
              options={reporterOptions}
              placeholder="مين بلّغ"
            />
          ) : (
            <>
              <label className="block text-xs text-gray-500 mb-1.5">المبلغ</label>
              {reporterMode === "fixed" ? (
                <input value={reporterText} onChange={(e) => setReporterText(e.target.value)} placeholder="—" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white" />
              ) : (
                <select value={reporterText} onChange={(e) => setReporterText(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">—</option>
                  {catOptions.reporter.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              )}
            </>
          )}
        </div>
      )}

      {showReceiver && (
        <div className="mb-4">
          {receiverMode === "account" ? (
            <ComboField
              label="مستلم البلاغ"
              value={receiverValue}
              onChange={(v) => { setReceiverQuery(v); setReceiverId(null); }}
              onSelectOption={(id) => setReceiverId(id)}
              options={receiverOptions}
              placeholder="—"
            />
          ) : (
            <>
              <label className="block text-xs text-gray-500 mb-1.5">مستلم البلاغ</label>
              {receiverMode === "fixed" ? (
                <input value={receiverText} onChange={(e) => setReceiverText(e.target.value)} placeholder="—" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white" />
              ) : (
                <select value={receiverText} onChange={(e) => setReceiverText(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white">
                  <option value="">—</option>
                  {catOptions.receiver.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              )}
            </>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? "جارٍ الحفظ..." : "حفظ"}
        </button>
        <button onClick={onCancel} aria-label="إلغاء" className="w-8 h-8 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0">
          <X size={14} className="text-white" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
