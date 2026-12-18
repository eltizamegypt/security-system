"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import {
fetchSiteIncidentDefaults,
saveSiteIncidentDefaults,
fetchSiteManagerForSite,
fetchCurrentUserId,
type SiteIncidentDefaults,
} from "@/lib/utils/incidents";

export default function IncidentDefaultsEditor({ siteId }: { siteId: string }) {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autoName, setAutoName] = useState<string | null>(null);
  const [useCustomReceiver, setUseCustomReceiver] = useState(false);
  const [receiverDisplayName, setReceiverDisplayName] = useState("");
  const [receiverDisplayTitle, setReceiverDisplayTitle] = useState("");
  const [projectManagerName, setProjectManagerName] = useState("");
  const [reporterDefaultTitle, setReporterDefaultTitle] = useState("");
  const [preparerDefaultName, setPreparerDefaultName] = useState("");
  const [preparerDefaultTitle, setPreparerDefaultTitle] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [defaults, mgr] = await Promise.all([
      fetchSiteIncidentDefaults(supabase, siteId),
      fetchSiteManagerForSite(supabase, siteId),
    ]);
    setAutoName(mgr?.name ?? null);
    setUseCustomReceiver(!!defaults.receiverDisplayName);
    setReceiverDisplayName(defaults.receiverDisplayName);
    setReceiverDisplayTitle(defaults.receiverDisplayTitle);
    setProjectManagerName(defaults.projectManagerName);
    setReporterDefaultTitle(defaults.reporterDefaultTitle);
    setPreparerDefaultName(defaults.preparerDefaultName);
    setPreparerDefaultTitle(defaults.preparerDefaultTitle);
    setLoading(false);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  async function handleSave() {
    setSaving(true);
    setSaved(false);
    const userId = await fetchCurrentUserId(supabase);
    const defaults: SiteIncidentDefaults = {
      receiverDisplayName: useCustomReceiver ? receiverDisplayName : "",
      receiverDisplayTitle: useCustomReceiver ? receiverDisplayTitle : "",
      projectManagerName,
      reporterDefaultTitle,
      preparerDefaultName,
      preparerDefaultTitle,
    };
    await saveSiteIncidentDefaults(supabase, siteId, defaults, userId);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  if (loading) return <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>;

  return (
    <div>
      <div className="mb-5">
        <label className="block text-xs text-gray-500 mb-2">مستلم البلاغ (مدير أمن الموقع)</label>
        <div className="flex gap-1 mb-2 bg-gray-100 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setUseCustomReceiver(false)}
            className={`flex-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${!useCustomReceiver ? "bg-white shadow-sm text-brand-900" : "text-gray-500"}`}
          >
            تلقائي
          </button>
          <button
            type="button"
            onClick={() => setUseCustomReceiver(true)}
            className={`flex-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${useCustomReceiver ? "bg-white shadow-sm text-brand-900" : "text-gray-500"}`}
          >
            اسم مخصّص
          </button>
        </div>
        {!useCustomReceiver ? (
          <div className="w-full bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5 text-sm text-gray-600">
            {autoName ?? "لا يوجد مدير موقع معيّن ونشط حاليًا"}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <input
              type="text"
              value={receiverDisplayName}
              onChange={(e) => setReceiverDisplayName(e.target.value)}
              placeholder="الاسم اللي هيظهر في تقرير الحادث"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={receiverDisplayTitle}
              onChange={(e) => setReceiverDisplayTitle(e.target.value)}
              placeholder="المسمى الوظيفي (اختياري)"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
            />
          </div>
        )}
        <p className="text-[10px] text-gray-400 mt-1">
          {useCustomReceiver ? "الاسم والمسمى الوظيفي دول هيظهروا في التقرير النهائي بدل القيم التلقائية." : `الاسم بيتحدّث تلقائيًا مع أي تغيير في مدير الموقع المعيّن فعليًا.`}
        </p>
      </div>

      <div className="mb-5">
        <label className="block text-xs text-gray-500 mb-1.5">اسم المبلغ — الوظيفة الافتراضية</label>
        <input
          type="text"
          value={reporterDefaultTitle}
          onChange={(e) => setReporterDefaultTitle(e.target.value)}
          placeholder="مثال: مشرف الوردية"
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
        />
        <p className="text-[10px] text-gray-400 mt-1">اسم المبلغ نفسه بيتغيّر لكل بلاغ، والوظيفة دي بس اللي بتتملى تلقائيًا وقابلة للتعديل لكل بلاغ لوحده.</p>
      </div>

      <div className="mb-5">
        <label className="block text-xs text-gray-500 mb-1.5">مدير المشروع (افتراضي)</label>
        <input
          type="text"
          value={projectManagerName}
          onChange={(e) => setProjectManagerName(e.target.value)}
          placeholder="مثال: عميد ممدوح كيلاني"
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
        />
        <p className="text-[10px] text-gray-400 mt-1">بيتملى تلقائيًا في أي بلاغ جديد، ويفضل قابل للتعديل لكل بلاغ لوحده.</p>
      </div>

      <div className="mb-5">
        <label className="block text-xs text-gray-500 mb-1.5">معدّ التقرير (افتراضي)</label>
        <div className="flex flex-col gap-2">
          <input
            type="text"
            value={preparerDefaultName}
            onChange={(e) => setPreparerDefaultName(e.target.value)}
            placeholder="الاسم"
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
          />
          <input
            type="text"
            value={preparerDefaultTitle}
            onChange={(e) => setPreparerDefaultTitle(e.target.value)}
            placeholder="المسمى الوظيفي"
            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
          />
        </div>
        <p className="text-[10px] text-gray-400 mt-1">هوية مستقلة عن مستلم البلاغ، وقابلة للتعديل لكل بلاغ لوحده.</p>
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
