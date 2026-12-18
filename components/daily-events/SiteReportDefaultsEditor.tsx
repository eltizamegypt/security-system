"use client";

import { useState,useEffect,useCallback } from "react";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
fetchSiteReportCategoryDefaults,
saveSiteReportCategoryDefaults,
fetchSiteReportCategoryDefaultOptions,
replaceCategoryDefaultOptions,
fetchReportCategories,
getCurrentAppUserId,
EMPTY_CATEGORY_DEFAULT,
type SiteReportCategoryDefault,
type CategoryDefaultOption,
type CategoryDefaultFieldKey,
type TextFieldMode,
type PersonFieldMode,
type ReportCategory,
} from "@/lib/utils/dailyEvents";
import { fetchActiveOperators,type SiteOperator } from "@/lib/utils/siteOperators";

type Receiver = { id: string; full_name_ar: string };

type CategoryConfig = Omit<SiteReportCategoryDefault, "report_category_id">;
type OptionsByField = Record<CategoryDefaultFieldKey, string[]>;
const EMPTY_OPTIONS: OptionsByField = { responsibility: [], action: [], reporter: [], receiver: [] };

function reporterFieldValue(operatorId: string | null, reporterId: string | null): string {
  if (operatorId) return `op:${operatorId}`;
  if (reporterId) return `user:${reporterId}`;
  return "";
}

function ModeToggle({
  options, value, onChange,
}: { options: { v: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1 mb-2 bg-gray-100 rounded-lg p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`flex-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${
            value === o.v ? "bg-white shadow-sm text-brand-900" : "text-gray-500"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function MultiValueEditor({
  values, onChange, placeholder,
}: { values: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  function add() {
    const v = draft.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft("");
  }
  return (
    <div>
      <div className="flex gap-1.5 mb-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm"
        />
        <button type="button" onClick={add} className="px-3 rounded-xl bg-gray-100 text-gray-600 text-xs font-medium shrink-0">
          + إضافة
        </button>
      </div>
      {values.length === 0 ? (
        <p className="text-[11px] text-gray-400">لسه مفيش اختيارات مضافة.</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v, i) => (
            <span key={`${v}-${i}`} className="flex items-center gap-1.5 bg-gray-100 rounded-full pl-1 pr-3 py-1 text-xs text-gray-700">
              {v}
              <button
                type="button"
                onClick={() => onChange(values.filter((_, idx) => idx !== i))}
                aria-label="حذف الاختيار"
                className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"
              >
                <X size={12} className="text-white" strokeWidth={2.5} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SiteReportDefaultsEditor({ siteId }: { siteId: string }) {
  const supabase = createClient();
  const [receivers, setReceivers] = useState<Receiver[]>([]);
  const [operators, setOperators] = useState<SiteOperator[]>([]);
  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const [configs, setConfigs] = useState<Record<string, CategoryConfig>>({});
  const [options, setOptions] = useState<Record<string, OptionsByField>>({});
  const [activeCatId, setActiveCatId] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [assignRes, ops, catConfigs, catOptions, cats] = await Promise.all([
      supabase.from("user_site_assignments").select("users(id, full_name_ar)").eq("site_id", siteId).eq("status", "active"),
      fetchActiveOperators(supabase, siteId),
      fetchSiteReportCategoryDefaults(supabase, siteId),
      fetchSiteReportCategoryDefaultOptions(supabase, siteId),
      fetchReportCategories(supabase, siteId),
    ]);
    type AssignRow = { users: { id: string; full_name_ar: string } | null };
    const people = ((assignRes.data ?? []) as unknown as AssignRow[]).map((a) => a.users).filter((u): u is Receiver => !!u);
    setReceivers(people);
    setOperators(ops);

    const cfgMap: Record<string, CategoryConfig> = {};
    catConfigs.forEach((c: SiteReportCategoryDefault) => {
      const { report_category_id, ...rest } = c;
      cfgMap[report_category_id] = rest;
    });
    setConfigs(cfgMap);

    const optMap: Record<string, OptionsByField> = {};
    catOptions.forEach((o: CategoryDefaultOption) => {
      if (!optMap[o.report_category_id]) optMap[o.report_category_id] = { responsibility: [], action: [], reporter: [], receiver: [] };
      optMap[o.report_category_id][o.field_key].push(o.value_text);
    });
    setOptions(optMap);

    const logCats = cats.filter((c) => c.section_kind === "log" && c.export_target !== "none");
    setCategories(logCats);
    setActiveCatId(logCats[0]?.id ?? "");
    setLoading(false);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  function updateConfig(patch: Partial<CategoryConfig>) {
    setConfigs((prev) => ({ ...prev, [activeCatId]: { ...(prev[activeCatId] ?? EMPTY_CATEGORY_DEFAULT), ...patch } }));
  }
  function updateOptions(field: CategoryDefaultFieldKey, list: string[]) {
    setOptions((prev) => ({
      ...prev,
      [activeCatId]: { ...(prev[activeCatId] ?? EMPTY_OPTIONS), [field]: list },
    }));
  }

  async function handleSave() {
    if (!activeCatId) return;
    setSaving(true);
    setSaved(false);
    const userId = await getCurrentAppUserId(supabase);
    const cfg = configs[activeCatId] ?? EMPTY_CATEGORY_DEFAULT;
    const opts = options[activeCatId] ?? EMPTY_OPTIONS;
    await saveSiteReportCategoryDefaults(supabase, siteId, activeCatId, cfg, userId);
    const multiFields: CategoryDefaultFieldKey[] = [];
    if (cfg.responsibility_mode === "multi") multiFields.push("responsibility");
    if (cfg.action_mode === "multi") multiFields.push("action");
    if (cfg.reporter_mode === "multi") multiFields.push("reporter");
    if (cfg.receiver_mode === "multi") multiFields.push("receiver");
    await Promise.all(multiFields.map((f) => replaceCategoryDefaultOptions(supabase, siteId, activeCatId, f, opts[f])));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (loading) return <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>;

  if (categories.length === 0) {
    return <p className="text-xs text-gray-400 text-center py-6">مفيش شيتات متاحة للموقع ده حاليًا.</p>;
  }

  const cfg = configs[activeCatId] ?? EMPTY_CATEGORY_DEFAULT;
  const opts = options[activeCatId] ?? EMPTY_OPTIONS;

  return (
    <div>
      <p className="text-[11px] text-gray-400 mb-4 leading-relaxed">
        القيم دي بتتملى تلقائي وقت تسجيل حدث بسيط — لكل شيت قيمه الخاصة.
      </p>

      <div className="flex gap-1.5 mb-5 overflow-x-auto pb-1">
        {categories.map((c) => {
          const active = c.id === activeCatId;
          return (
            <button
              key={c.id}
              onClick={() => setActiveCatId(c.id)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                active ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-600"
              }`}
            >
              {c.name_ar}
            </button>
          );
        })}
      </div>

      <div className="mb-6">
        <label className="block text-xs font-bold text-gray-700 mb-1.5">المسئولية</label>
        <ModeToggle
          options={[{ v: "fixed", label: "نص ثابت" }, { v: "multi", label: "اختيار من متعدد" }]}
          value={cfg.responsibility_mode}
          onChange={(v) => updateConfig({ responsibility_mode: v as TextFieldMode })}
        />
        {cfg.responsibility_mode === "fixed" ? (
          <input
            value={cfg.responsibility_text ?? ""}
            onChange={(e) => updateConfig({ responsibility_text: e.target.value || null })}
            placeholder="اكتب المسئولية..."
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
          />
        ) : (
          <MultiValueEditor
            values={opts.responsibility}
            onChange={(v) => updateOptions("responsibility", v)}
            placeholder="اكتب اختيار وضيفه..."
          />
        )}
      </div>

      <div className="mb-6">
        <label className="block text-xs font-bold text-gray-700 mb-1.5">الإجراء المتخذ</label>
        <ModeToggle
          options={[{ v: "fixed", label: "نص ثابت" }, { v: "multi", label: "اختيار من متعدد" }]}
          value={cfg.action_mode}
          onChange={(v) => updateConfig({ action_mode: v as TextFieldMode })}
        />
        {cfg.action_mode === "fixed" ? (
          <textarea
            value={cfg.action_taken ?? ""}
            onChange={(e) => updateConfig({ action_taken: e.target.value || null })}
            rows={2}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none"
            placeholder="مثال: تم اخطار العميد ممدوح كيلاني LMD"
          />
        ) : (
          <MultiValueEditor
            values={opts.action}
            onChange={(v) => updateOptions("action", v)}
            placeholder="اكتب اختيار وضيفه..."
          />
        )}
      </div>

      <div className="mb-6">
        <label className="block text-xs font-bold text-gray-700 mb-1.5">المبلغ</label>
        <ModeToggle
          options={[{ v: "account", label: "حسابات الأفراد" }, { v: "fixed", label: "نص ثابت" }, { v: "multi", label: "اختيار من متعدد" }]}
          value={cfg.reporter_mode}
          onChange={(v) => updateConfig({ reporter_mode: v as PersonFieldMode })}
        />
        {cfg.reporter_mode === "account" && (
          <select
            value={reporterFieldValue(cfg.operator_id, cfg.reporter_id)}
            onChange={(e) => {
              const raw = e.target.value;
              if (!raw) { updateConfig({ operator_id: null, reporter_id: null }); return; }
              const [kind, id] = raw.split(":");
              updateConfig(kind === "op" ? { operator_id: id, reporter_id: null } : { operator_id: null, reporter_id: id });
            }}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
          >
            <option value="">— بدون —</option>
            {operators.length > 0 && (
              <optgroup label="أفراد التشغيل">
                {operators.map((o) => <option key={o.id} value={`op:${o.id}`}>{o.full_name}</option>)}
              </optgroup>
            )}
            {receivers.length > 0 && (
              <optgroup label="فريق الموقع">
                {receivers.map((r) => <option key={r.id} value={`user:${r.id}`}>{r.full_name_ar}</option>)}
              </optgroup>
            )}
          </select>
        )}
        {cfg.reporter_mode === "fixed" && (
          <input
            value={cfg.reporter_text ?? ""}
            onChange={(e) => updateConfig({ reporter_text: e.target.value || null })}
            placeholder="اكتب اسم المبلغ..."
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
          />
        )}
        {cfg.reporter_mode === "multi" && (
          <MultiValueEditor
            values={opts.reporter}
            onChange={(v) => updateOptions("reporter", v)}
            placeholder="اكتب اسم وضيفه..."
          />
        )}
      </div>

      <div className="mb-5">
        <label className="block text-xs font-bold text-gray-700 mb-1.5">مستلم البلاغ</label>
        <ModeToggle
          options={[{ v: "account", label: "حسابات الأفراد" }, { v: "fixed", label: "نص ثابت" }, { v: "multi", label: "اختيار من متعدد" }]}
          value={cfg.receiver_mode}
          onChange={(v) => updateConfig({ receiver_mode: v as PersonFieldMode })}
        />
        {cfg.receiver_mode === "account" && (
          <select
            value={cfg.receiver_id ?? ""}
            onChange={(e) => updateConfig({ receiver_id: e.target.value || null })}
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
          >
            <option value="">— بدون —</option>
            {receivers.map((r) => <option key={r.id} value={r.id}>{r.full_name_ar}</option>)}
          </select>
        )}
        {cfg.receiver_mode === "fixed" && (
          <input
            value={cfg.receiver_text ?? ""}
            onChange={(e) => updateConfig({ receiver_text: e.target.value || null })}
            placeholder="اكتب اسم المستلم..."
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
          />
        )}
        {cfg.receiver_mode === "multi" && (
          <MultiValueEditor
            values={opts.receiver}
            onChange={(v) => updateOptions("receiver", v)}
            placeholder="اكتب اسم وضيفه..."
          />
        )}
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50"
      >
        {saving ? "جارٍ الحفظ..." : saved ? "✓ اتحفظ" : "حفظ"}
      </button>
    </div>
  );
}
