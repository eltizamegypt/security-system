"use client";

import { useState,useEffect,useCallback,useRef } from "react";
import { Camera,ImagePlus,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useActiveOperator } from "@/components/opc/ActiveOperatorProvider";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import {
IncidentCategory,
fetchIncidentCategories,
fetchDeploymentPointsForSite,
DeploymentPoint,
fetchCurrentUserProfile,
fetchCurrentUserId,
fetchSiteManagerForSite,
fetchPrimaryClientContact,
fetchRecentConcernedParties,
fetchSiteIncidentDefaults,
PersonProfile,
ClientContact,
SiteIncidentDefaults,
generateIncidentCode,
uploadIncidentPhoto,
attachPhotosToIncident,
} from "@/lib/utils/incidents";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 mb-1.5">
      <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" aria-hidden="true" />
      <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" aria-hidden="true" />
      <p className="text-sm font-bold text-brand-900">{children}</p>
    </div>
  );
}

export function ComboField({
  label, value, onChange, onSelectOption, options, placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onSelectOption: (id: string | null) => void;
  options: { id: string; name: string }[];
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);
  const filtered = options.filter((o) => o.name.includes(value.trim()));
  return (
    <div ref={wrapRef} className="relative flex-1 min-w-0">
      <SectionTitle>{label}</SectionTitle>
      <input
        value={value}
        onChange={(e) => { onChange(e.target.value); onSelectOption(null); }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className="w-full text-sm border border-brand-900 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-brand-sky/40"
      />
      {open && filtered.length > 0 && (
        <div className="absolute z-20 mt-1 w-full max-h-48 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg py-1">
          {filtered.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => { onChange(o.name); onSelectOption(o.id); setOpen(false); }}
              className="w-full text-right px-3 py-2 text-sm text-brand-900 hover:bg-brand-sky-soft/50"
            >
              {o.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function IncidentForm({
  siteId,
  onSaved,
  onCancel,
  skipReview = false,
}: {
  siteId: string;
  onSaved: (incidentId: string) => void;
  onCancel: () => void;
  skipReview?: boolean;
}) {
  const desk = false;
  const supabase = createClient();
  const { operatorId, operator } = useActiveOperator();

  const [categories, setCategories] = useState<IncidentCategory[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [categoryFreeText, setCategoryFreeText] = useState("");

  const [deploymentPoints, setDeploymentPoints] = useState<DeploymentPoint[]>([]);
  const [locationPointId, setLocationPointId] = useState("");
  const [locationFree, setLocationFree] = useState("");

  const [reporterProfile, setReporterProfile] = useState<PersonProfile | null>(null);
  const [receiverProfile, setReceiverProfile] = useState<{ id: string; name: string; jobTitle: string } | null>(null);
  const [projectManager, setProjectManager] = useState<ClientContact | null>(null);
  const [siteDefaults, setSiteDefaults] = useState<SiteIncidentDefaults | null>(null);

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const [incidentDate, setIncidentDate] = useState(todayStr);
  const [incidentTime, setIncidentTime] = useState(now.toTimeString().slice(0, 5));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [description, setDescription] = useState("");
  const [immediateAction, setImmediateAction] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [concernedParty, setConcernedParty] = useState("");
  const [recentParties, setRecentParties] = useState<string[]>([]);
  const [photos, setPhotos] = useState<{ localUrl: string; remoteUrl: string | null; uploading: boolean }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    const [cats, points, reporter, receiver, pm, recents, defaults] = await Promise.all([
      fetchIncidentCategories(supabase),
      fetchDeploymentPointsForSite(supabase, siteId),
      fetchCurrentUserProfile(supabase),
      fetchSiteManagerForSite(supabase, siteId),
      fetchPrimaryClientContact(supabase, siteId),
      fetchRecentConcernedParties(supabase, siteId),
      fetchSiteIncidentDefaults(supabase, siteId),
    ]);
    setCategories(cats);
    setDeploymentPoints(points);
    setReporterProfile(reporter);
    setReceiverProfile(receiver);
    setProjectManager(pm);
    setRecentParties(recents);
    setSiteDefaults(defaults);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadData(); }, [loadData]);

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = "";

    const MAX_PHOTOS = 4;
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`أقصى عدد صور للحادث ${MAX_PHOTOS} صور`);
      return;
    }
    const accepted = files.slice(0, remaining);
    setError(files.length > remaining ? `اتقبل أول ${remaining} صور فقط` : "");

    const startIndex = photos.length;
    setPhotos((prev) => [...prev, ...accepted.map((f) => ({ localUrl: URL.createObjectURL(f), remoteUrl: null, uploading: true }))]);

    await Promise.all(
      accepted.map(async (file, i) => {
        const url = await uploadIncidentPhoto(supabase, file);
        setPhotos((prev) => {
          const next = [...prev];
          const idx = startIndex + i;
          if (next[idx]) next[idx] = { ...next[idx], remoteUrl: url, uploading: false };
          return next;
        });
      })
    );
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    if (!categoryId && !categoryFreeText.trim()) { setError("اختار نوع الحادث أو اكتبه"); return; }
    if (!locationPointId && !locationFree.trim()) { setError("اختار مكان الحادث أو اكتبه"); return; }
    if (photos.some((p) => p.uploading)) { setError("استنى الصور تخلص رفعها أول"); return; }

    setSaving(true);
    setError("");
    try {
      const userId = await fetchCurrentUserId(supabase);
      const code = await generateIncidentCode(supabase, siteId);

      const { data: inserted, error: insErr } = await supabase
        .from("incidents")
        .insert({
          code,
          site_id: siteId,
          incident_datetime: new Date(`${incidentDate}T${incidentTime}:00`).toISOString(),
          category_id: categoryId || null,
          category_free_text: categoryId ? null : (categoryFreeText || null),
          location_point_id: locationPointId || null,
          location_free: locationPointId ? null : (locationFree || null),
          description: description || null,
          immediate_action: immediateAction || null,
          recommendations: recommendations || null,
          concerned_party: concernedParty || null,
          reported_by: userId,
          operator_id: operatorId,
          reported_by_display_name: operator?.name || null,
          reported_by_display_title: siteDefaults?.reporterDefaultTitle || null,
          received_by: receiverProfile?.id ?? null,
          received_by_display_name: siteDefaults?.receiverDisplayName || null,
          received_by_display_title: siteDefaults?.receiverDisplayTitle || null,
          client_contact_id: projectManager?.id ?? null,
          project_manager_name: siteDefaults?.projectManagerName || projectManager?.name || null,
          preparer_name: siteDefaults?.preparerDefaultName || null,
          preparer_title: siteDefaults?.preparerDefaultTitle || null,
          status: "submitted",
        })
        .select("id")
        .single();

      if (insErr || !inserted) {
        setError(insErr?.message ?? "فشل حفظ الحادث، حاول مرة أخرى");
        setSaving(false);
        return;
      }

      const urls = photos.map((p) => p.remoteUrl).filter((u): u is string => !!u);
      await attachPhotosToIncident(supabase, inserted.id, urls, userId);

      onSaved(inserted.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setSaving(false);
  }

  return (
    <div dir="rtl" className={desk ? "grid grid-cols-2 gap-x-8 items-start" : ""}>
      <div className={`flex items-center justify-between mb-4 ${desk ? "col-span-2" : ""}`}>
        <span className="text-base font-bold text-brand-900">تقرير حادث جديد</span>
        <button onClick={onCancel} aria-label="إغلاق" className={`w-7 h-7 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all ${desk ? "hidden" : ""}`}>
          <X size={14} className="text-white" strokeWidth={2.5} />
        </button>
      </div>

      <div>
      <div className="mb-3">
        <SectionTitle>صور الحادث</SectionTitle>
        <div className="flex gap-3">
          <label className={`relative flex-1 flex flex-col items-center bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 pb-3 overflow-hidden shadow-sm active:shadow-none active:scale-[0.98] transition-all ${desk ? "hidden" : ""} ${photos.length >= 4 ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 4} />
            <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
              <div className="absolute -left-3 -top-3 w-14 h-14 rotate-45 rounded-lg bg-brand-900/[0.04]" />
              <div className="absolute -right-4 -bottom-4 w-16 h-16 rotate-45 rounded-lg bg-brand-900/[0.04]" />
            </div>
            <div className="flex items-center justify-center h-11 shrink-0" aria-hidden="true">
              <div className="w-8 h-8 rotate-45 rounded-lg border bg-brand-sky-soft border-brand-sky/50 flex items-center justify-center">
                <Camera size={15} className="-rotate-45 text-brand-sky-dark" />
              </div>
            </div>
            <h3 className="text-[13px] font-bold text-brand-900">تصوير</h3>
            <p className="text-[10.5px] text-gray-500 mt-0.5">Take photo</p>
          </label>
          <label className={`relative flex-1 flex flex-col items-center bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 pb-3 overflow-hidden shadow-sm active:shadow-none active:scale-[0.98] transition-all ${photos.length >= 4 ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
            <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 4} />
            <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
              <div className="absolute -left-3 -top-3 w-14 h-14 rotate-45 rounded-lg bg-brand-900/[0.04]" />
              <div className="absolute -right-4 -bottom-4 w-16 h-16 rotate-45 rounded-lg bg-brand-900/[0.04]" />
            </div>
            <div className="flex items-center justify-center h-11 shrink-0" aria-hidden="true">
              <div className="w-8 h-8 rotate-45 rounded-lg border bg-brand-lime-soft border-brand-lime/50 flex items-center justify-center">
                <ImagePlus size={15} className="-rotate-45 text-brand-lime-dark" />
              </div>
            </div>
            <h3 className="text-[13px] font-bold text-brand-900">{desk ? "اختر الصور أو اسحبها هنا" : "رفع من المعرض"}</h3>
            <p className="text-[10.5px] text-gray-500 mt-0.5">{desk ? "حتى ٤ صور" : "Upload photo"}</p>
          </label>
        </div>
        {photos.length > 0 && (
          <div className="grid grid-cols-4 gap-2 mt-2">
            {photos.map((p, i) => (
              <div key={i} className="relative w-full aspect-square rounded-lg overflow-hidden border border-gray-200">
                <img src={p.localUrl} alt="" className={`w-full h-full object-cover ${p.uploading ? "opacity-50" : ""}`} />
                {p.uploading && <div className="absolute inset-0 flex items-center justify-center"><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /></div>}
                {!p.uploading && (
                  <button onClick={() => removePhoto(i)} className="absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-black/60 rounded-full flex items-center justify-center" aria-label="حذف الصورة">
                    <X size={11} className="text-white" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-3 flex items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowDatePicker((v) => !v)}
            className="flex items-center gap-2"
          >
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold text-brand-900 shrink-0"
              style={{ background: "linear-gradient(135deg, #7EC6EE, #CEDA51)" }}
            >
              {new Date(incidentDate + "T00:00:00").getDate()}
            </span>
            <span className="text-[12px] text-gray-600 whitespace-nowrap">
              {new Date(`${incidentDate}T${incidentTime}:00`).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })} — {incidentTime}
            </span>
            {(incidentDate !== todayStr) && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-medium whitespace-nowrap">تاريخ سابق</span>
            )}
          </button>
          {showDatePicker && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setShowDatePicker(false)} />
              <div className="absolute right-0 top-full mt-2 z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-3 w-60">
                <MiniCalendar value={incidentDate} max={todayStr} onChange={(d) => setIncidentDate(d)} />
                <div className="mt-2 pt-2 border-t border-gray-100">
                  <label className="text-[10px] text-gray-400 block mb-1">التوقيت</label>
                  <input type="time" value={incidentTime} onChange={(e) => setIncidentTime(e.target.value)} className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5" />
                </div>
                <button onClick={() => setShowDatePicker(false)} className="w-full text-center text-[11px] text-blue-600 mt-2">تم</button>
              </div>
            </>
          )}
        </div>
        {incidentDate === todayStr && !showDatePicker && (
          <button type="button" onClick={() => setShowDatePicker(true)} className="text-[10px] text-blue-600 underline shrink-0">
            تسجيل لتاريخ قديم؟ اضغط هنا
          </button>
        )}
      </div>

      </div>
      <div>
      <div className="flex gap-3 mb-3">
        <ComboField
          label="نوع الحادث"
          value={categoryFreeText || categories.find((c) => c.id === categoryId)?.name_ar || ""}
          onChange={setCategoryFreeText}
          onSelectOption={(id) => setCategoryId(id ?? "")}
          options={categories.map((c) => ({ id: c.id, name: c.name_ar }))}
          placeholder="مثال: حريق، سرقة..."
        />
        <ComboField
          label="مكان الحادث"
          value={locationFree || deploymentPoints.find((p) => p.id === locationPointId)?.name || ""}
          onChange={setLocationFree}
          onSelectOption={(id) => setLocationPointId(id ?? "")}
          options={deploymentPoints.map((p) => ({ id: p.id, name: p.name }))}
          placeholder="مثال: البوابة الرئيسية"
        />
      </div>

      <div className="mb-3">
        <SectionTitle>وصف الحادث</SectionTitle>
        <div className="relative">
          <textarea
            rows={desk ? 6 : 4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="اكتب تفاصيل ما حدث بالكامل"
            className="w-full text-sm border border-gray-200 rounded-xl px-3 pt-2.5 pb-10 resize-none"
          />
        </div>
      </div>

      <div className="mb-4">
        <SectionTitle>الجهة المعنية بالحادث</SectionTitle>
        <input value={concernedParty} onChange={(e) => setConcernedParty(e.target.value)} placeholder="مثال: مقاول التشطيبات" className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2" />
        {recentParties.length > 0 && (
          <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
            {recentParties.map((p, i) => (
              <button key={i} type="button" onClick={() => setConcernedParty(p)} className="text-[11px] whitespace-nowrap bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 text-gray-600 hover:bg-gray-100">{p}</button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3">
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}

      <button onClick={handleSubmit} disabled={saving} className="w-full bg-brand-900 text-white text-sm font-bold py-3 rounded-xl hover:bg-brand-800 disabled:opacity-50">
        {saving ? "جارٍ الحفظ..." : skipReview ? "حفظ ومتابعة التوجيه" : "إرسال البلاغ"}
      </button>
      </div>
    </div>
  );
}
