"use client";

import { useState,useEffect,useCallback,useRef } from "react";
import { Camera,ImagePlus,X,AlertTriangle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import IncidentForm,{ ComboField } from "@/components/incidents/IncidentForm";
import { useActiveOperator } from "@/components/opc/ActiveOperatorProvider";
import { fetchDeploymentPointsForSite,DeploymentPoint } from "@/lib/utils/incidents";
import {
ReportCategory,
CategoryField,
getCurrentAppUser,
findOrCreateDailyReport,
attachPhotosToEntry,
fetchAllCategoryFields,
fetchSiteReportCategoryDefault,
resolveAutoFillDefaults,
type ResolvedAutoFill,
categoryIconFor,
normalizeFieldOptions,
type NewEntryRow,
} from "@/lib/utils/dailyEvents";
import { isSysField } from "@/lib/utils/reportSheetSchema";
import { entryTimeForOperationalDate } from "@/lib/utils/operationalDay";

const MONTHLY_ONLY_CODES = ["training_sessions", "hse_training", "notable_achievements"];

export default function QuickEventForm({
  categories,
  siteId,
  operationalDate,
  onSaved,
  onOpenCounter,
}: {
  categories: ReportCategory[];
  siteId: string;
  operationalDate: string;
  onSaved: (created?: NewEntryRow) => void;
  onOpenCounter: (category: ReportCategory) => void;
}) {
  const supabase = createClient();
  const desk = false;
  const { operatorId, operator } = useActiveOperator();

  const [description, setDescription] = useState("");
  const [locationZone, setLocationZone] = useState("");
  const [locationZonePointId, setLocationZonePointId] = useState<string | null>(null);
  const [deploymentPoints, setDeploymentPoints] = useState<DeploymentPoint[]>([]);
  const [locationBuilding, setLocationBuilding] = useState("");
  const [locationUnit, setLocationUnit] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [photos, setPhotos] = useState<{ localUrl: string; remoteUrl: string | null; uploading: boolean; file?: File; error?: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [recentDescriptions, setRecentDescriptions] = useState<string[]>([]);
  const [fieldsByCategory, setFieldsByCategory] = useState<Record<string, CategoryField[]>>({});
  const [customValues, setCustomValues] = useState<Record<string, string | boolean>>({});
  const [autoFill, setAutoFill] = useState<ResolvedAutoFill | null>(null);
  const autoFillCache = useRef<Map<string, ResolvedAutoFill>>(new Map());
  const autoFillRequestId = useRef(0);
  const [preloadedUser, setPreloadedUser] = useState<{ id: string; nameAr: string; nameEn: string } | null>(null);
  const [preloadedReportId, setPreloadedReportId] = useState<string | null>(null);
  const [isIncidentMode, setIsIncidentMode] = useState(false);
  const { can } = useScreenAccess();
  const canIncident = can("incident.create");

  useEffect(() => {
    fetchDeploymentPointsForSite(supabase, siteId).then(setDeploymentPoints);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const generalCategory = categories.find((c) => c.code === "general");
    const categoryId = selectedCategoryId ?? generalCategory?.id ?? categories[0]?.id ?? null;
    if (!categoryId) { setAutoFill(null); return; }
    const cached = autoFillCache.current.get(categoryId);
    if (cached) { setAutoFill(cached); return; }
    const requestId = ++autoFillRequestId.current;
    fetchSiteReportCategoryDefault(supabase, siteId, categoryId).then((def) => {
      const resolved = resolveAutoFillDefaults(def);
      autoFillCache.current.set(categoryId, resolved);
      if (requestId === autoFillRequestId.current) setAutoFill(resolved);
    });
  }, [siteId, selectedCategoryId, categories]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    getCurrentAppUser(supabase).then(setPreloadedUser);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    setPreloadedReportId(null);
    supabase
      .from("daily_reports")
      .select("id")
      .eq("site_id", siteId)
      .eq("operational_date", operationalDate)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setPreloadedReportId((data?.id as string | undefined) ?? null);
      });
    return () => { cancelled = true; };
  }, [siteId, operationalDate]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSuggestions = useCallback(async () => {
    const { data } = await supabase
      .from("daily_report_entries")
      .select("description, daily_reports!inner(site_id)")
      .eq("daily_reports.site_id", siteId)
      .order("created_at", { ascending: false })
      .limit(40);
    const descs: string[] = [];
    (data ?? []).forEach((r: { description: string | null }) => {
      if (r.description && !descs.includes(r.description) && descs.length < 6) descs.push(r.description);
    });
    setRecentDescriptions(descs);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSuggestions(); }, [loadSuggestions]);

  useEffect(() => {
    if (categories.length === 0) return;
    fetchAllCategoryFields(supabase, categories.map((c) => c.id)).then((m) => {
      const filtered: Record<string, CategoryField[]> = {};
      Object.entries(m).forEach(([k, arr]) => { filtered[k] = arr.filter((f) => !isSysField(f.field_key)); });
      setFieldsByCategory(filtered);
    });
  }, [categories]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setCustomValues({}); }, [selectedCategoryId]);

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = "";
    await addPhotoFiles(files);
  }

  async function addPhotoFiles(files: File[]) {

    const MAX_PHOTOS = 6;
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`أقصى عدد صور للحدث الواحد ${MAX_PHOTOS} صور`);
      return;
    }
    const accepted = files.slice(0, remaining);
    setError(files.length > remaining ? `أقصى عدد صور للحدث الواحد ${MAX_PHOTOS} صور — اتقبل أول ${remaining}` : "");

    const startIndex = photos.length;
    const localEntries = accepted.map((f) => ({ localUrl: URL.createObjectURL(f), remoteUrl: null, uploading: true, file: f }));
    setPhotos((prev) => [...prev, ...localEntries]);

    let next = 0;
    const worker = async () => {
      while (next < accepted.length) {
        const i = next++;
        await uploadAt(startIndex + i, accepted[i]);
      }
    };
    await Promise.all([worker(), worker()]);
  }

  async function uploadAt(idx: number, file: File) {
    setPhotos((prev) => prev.map((p, i) => (i === idx ? { ...p, uploading: true, error: undefined } : p)));
    const { uploadEventPhotoResult } = await import("@/lib/utils/photoUpload");
    const { url, error: upErr } = await uploadEventPhotoResult(supabase, file);
    setPhotos((prev) => prev.map((p, i) => (i === idx ? { ...p, remoteUrl: url, uploading: false, error: url ? undefined : (upErr ?? "تعذّر رفع الصورة") } : p)));
    if (!url) setError(upErr ?? "تعذّر رفع الصورة");
  }

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    if (!description.trim() && photos.length === 0) {
      setError("اكتب وصف أو ارفع صورة الأول");
      return;
    }
    if (photos.some((p) => p.uploading)) {
      setError("استنى الصور تخلص رفعها أول");
      return;
    }
    if (photos.some((p) => p.error)) {
      setError("فيه صورة لم تُرفع — اضغط عليها لإعادة المحاولة أو احذفها قبل الحفظ");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const currentUser = preloadedUser ?? await getCurrentAppUser(supabase);
      const userId = currentUser?.id ?? null;
      const report = preloadedReportId
        ? { id: preloadedReportId }
        : await findOrCreateDailyReport(supabase, siteId, operationalDate);
      if (!report) {
        setError("تعذر إنشاء تقرير اليوم، حاول مرة أخرى");
        setSaving(false);
        return;
      }
      if (!preloadedReportId) setPreloadedReportId(report.id);

      const generalCategory = categories.find((c) => c.code === "general");
      const categoryId = selectedCategoryId ?? generalCategory?.id ?? categories[0]?.id;
      const category = categories.find((c) => c.id === categoryId);
      if (!category) {
        setError("مفيش أقسام متاحة حاليًا، تواصل مع المطوّر");
        setSaving(false);
        return;
      }

      const entryTime = entryTimeForOperationalDate(operationalDate);
      const descVal = description.trim() || null;
      const pointId = locationZonePointId || null;
      const freeVal = locationZonePointId ? null : (locationZone.trim() || null);
      const buildingVal = locationBuilding.trim() || null;
      const unitVal = locationUnit.trim() || null;
      const customVal = Object.keys(customValues).length > 0 ? customValues : null;

      const { data: inserted, error: insErr } = await supabase
        .from("daily_report_entries")
        .insert({
          daily_report_id: report.id,
          report_category_id: category.id,
          section_kind: category.section_kind,
          entry_time: entryTime,
          description: descVal,
          location_point_id: pointId,
          location_free: freeVal,
          location_building: buildingVal,
          location_unit: unitVal,
          reporter_id: userId,
          operator_id: operatorId,
          entry_status: "DONE",
          included_in_report: true,
          include_in_monthly_report: true,
          custom_fields: customVal,
          responsibility_text: autoFill?.responsibility_text ?? null,
          action_taken: autoFill?.action_taken ?? null,
          receiver_id: autoFill?.receiver_id ?? null,
          receiver_text: autoFill?.receiver_text ?? null,
        })
        .select("id")
        .single();

      if (insErr || !inserted) {
        setError(insErr?.message ?? "فشل حفظ الحدث، حاول مرة أخرى");
        setSaving(false);
        return;
      }

      const photoUrls = photos.map((p) => p.remoteUrl).filter((u): u is string => !!u);
      const newRow: NewEntryRow = {
        id: inserted.id,
        daily_report_id: report.id,
        report_category_id: category.id,
        section_kind: category.section_kind,
        seq_no: null,
        entry_time: entryTime,
        location_free: freeVal,
        location_point_id: pointId,
        location_unit: unitVal,
        location_building: buildingVal,
        description: descVal,
        responsibility_id: null,
        responsibility_text: autoFill?.responsibility_text ?? null,
        action_taken: autoFill?.action_taken ?? null,
        reporter_id: userId,
        operator_id: operatorId,
        reporter_text: null,
        receiver_id: autoFill?.receiver_id ?? null,
        receiver_text: autoFill?.receiver_text ?? null,
        entry_status: "DONE",
        counter_payload: null,
        custom_fields: customVal,
        included_in_report: true,
        is_achievement: false,
        created_at: entryTime,
        categoryName: category.name_ar,
        categoryCode: category.code,
        photos: photoUrls.map((url, i) => ({ id: `opt-${i}`, url, includeInReport: true })),
        reporterName: operator?.name ?? currentUser?.nameAr ?? "—",
        reporterNameEn: operator?.name ?? currentUser?.nameEn ?? "—",
      };

      if (photoUrls.length > 0) {
        attachPhotosToEntry(supabase, inserted.id, photoUrls, userId)
          .then(() => onSaved())
          .catch(() => {  });
      }

      setDescription("");
      setLocationZone("");
      setLocationZonePointId(null);
      setLocationBuilding("");
      setLocationUnit("");
      setSelectedCategoryId(null);
      setPhotos([]);
      setCustomValues({});
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
      onSaved(newRow);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setSaving(false);
  }

  const logCategories = categories.filter(
    (c) => (c.section_kind === "log" || c.code === "car_counter") && c.code !== "general" && !MONTHLY_ONLY_CODES.includes(c.code)
  );

  if (isIncidentMode) {
    return (
      <IncidentForm
        siteId={siteId}
        skipReview
        onSaved={() => { setIsIncidentMode(false); onSaved(); }}
        onCancel={() => setIsIncidentMode(false)}
      />
    );
  }

  return (
    <div dir="rtl" className={desk ? "grid grid-cols-2 gap-8 items-start" : ""}>
      <div className="mb-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" aria-hidden="true" />
          <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" aria-hidden="true" />
          <p className="text-[10px] text-gray-400">الصور</p>
        </div>
        <div className="flex gap-3" onDragOver={desk ? (e) => e.preventDefault() : undefined} onDrop={desk ? (e) => { e.preventDefault(); addPhotoFiles(Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"))); } : undefined}>
          <label className={`relative flex-1 flex flex-col items-center bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 pb-3 overflow-hidden shadow-sm active:shadow-none active:scale-[0.98] transition-all ${desk ? "hidden" : ""} ${photos.length >= 6 ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 6} />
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
          <label className={`relative flex-1 flex flex-col items-center bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 pb-3 overflow-hidden shadow-sm active:shadow-none active:scale-[0.98] transition-all ${photos.length >= 6 ? "opacity-40 pointer-events-none" : "cursor-pointer"}`}>
            <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 6} />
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
            <p className="text-[10.5px] text-gray-500 mt-0.5">{desk ? "حتى ٦ صور" : "Upload photo"}</p>
          </label>
        </div>
        {photos.length > 0 && (
          <div className={`grid gap-2 mt-2 ${desk ? "grid-cols-3" : "grid-cols-4"}`}>
            {photos.map((p, i) => (
              <div key={i} className="relative w-full aspect-square rounded-lg overflow-hidden border border-gray-200">
                <img src={p.localUrl} alt="" className={`w-full h-full object-cover ${p.uploading || p.error ? "opacity-50" : ""}`} />
                {p.error && !p.uploading && (
                  <button
                    onClick={() => p.file && uploadAt(i, p.file)}
                    className="absolute inset-0 flex flex-col items-center justify-center bg-red-600/60 text-white"
                    aria-label="فشل رفع الصورة — إعادة المحاولة"
                  >
                    <AlertTriangle size={14} />
                    <span className="text-[9px] font-bold mt-0.5">أعد المحاولة</span>
                  </button>
                )}
                {p.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
                {!p.uploading && (
                  <button onClick={() => removePhoto(i)} style={{ zIndex: 1 }} className="absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-black/60 rounded-full flex items-center justify-center" aria-label="حذف الصورة">
                    <X size={11} className="text-white" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
      <div className="mb-3">
        <textarea
          rows={desk ? 5 : 3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="اكتب وصف الحدث..."
          className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-brand-sky/40"
        />
        {recentDescriptions.length > 0 && (
          <div className="flex gap-1.5 mt-2 overflow-x-auto pb-1">
            {recentDescriptions.map((d, i) => (
              <button
                key={i}
                onClick={() => setDescription(d)}
                className="text-[11px] whitespace-nowrap bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1 text-gray-600 hover:bg-gray-100"
              >
                {d.length > 24 ? d.slice(0, 24) + "…" : d}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mb-4">
        <div className="grid grid-cols-3 gap-2">
          <ComboField
            label="المنطقة"
            value={locationZonePointId ? (deploymentPoints.find((p) => p.id === locationZonePointId)?.name ?? "") : locationZone}
            onChange={(v) => { setLocationZone(v); setLocationZonePointId(null); }}
            onSelectOption={(id) => setLocationZonePointId(id)}
            options={deploymentPoints.map((p) => ({ id: p.id, name: p.name }))}
            placeholder="مثال: بوابة ١"
          />
          <div>
            <label className="text-[9.5px] text-gray-400 block mb-1">المبنى</label>
            <input value={locationBuilding} onChange={(e) => setLocationBuilding(e.target.value)} placeholder="مثال: مبنى A" className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5" />
          </div>
          <div>
            <label className="text-[9.5px] text-gray-400 block mb-1">الوحدة</label>
            <input value={locationUnit} onChange={(e) => setLocationUnit(e.target.value)} placeholder="مثال: ١٠١" className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5" />
          </div>
        </div>
      </div>

      {logCategories.length > 0 && (
        <div className="mb-4">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="w-[7px] h-[7px] bg-brand-900/70 rotate-45 rounded-[2px]" aria-hidden="true" />
            <span className="w-[7px] h-[7px] bg-brand-sky-dark/70 rotate-45 rounded-[2px]" aria-hidden="true" />
            <p className="text-[10px] text-gray-400">القسم (اختياري)</p>
          </div>
          <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(logCategories.length + 1, desk ? 4 : 3)}, 1fr)` }}>
            {logCategories.map((c) => {
              const Icon = categoryIconFor(c.code);
              const isCounter = c.code === "car_counter";
              const active = !isCounter && selectedCategoryId === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => (isCounter ? onOpenCounter(c) : setSelectedCategoryId(active ? null : c.id))}
                  className={`relative flex flex-col items-center rounded-2xl border pt-2 pb-2 px-1 overflow-hidden transition-colors ${
                    active ? "bg-brand-900 border-brand-900" : "bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft border-brand-900"
                  }`}
                >
                  {!active && (
                    <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
                      <div className="absolute -left-2 -top-2 w-9 h-9 rotate-45 rounded-md bg-brand-900/[0.04]" />
                      <div className="absolute -right-2 -bottom-2 w-9 h-9 rotate-45 rounded-md bg-brand-900/[0.04]" />
                    </div>
                  )}
                  <div className="flex items-center justify-center h-7 shrink-0" aria-hidden="true">
                    <div className={`w-6 h-6 rotate-45 rounded-md border flex items-center justify-center ${
                      active ? "bg-white/15 border-white/30" : "bg-brand-sky-soft border-brand-sky/50"
                    }`}>
                      <Icon size={12} className={`-rotate-45 ${active ? "text-white" : "text-brand-sky-dark"}`} />
                    </div>
                  </div>
                  <span className={`text-[10.5px] font-bold text-center leading-tight mt-1 ${active ? "text-white" : "text-brand-900"}`}>
                    {c.name_ar}
                  </span>
                  <span className={`text-[9px] text-center leading-tight ${active ? "text-white/70" : "text-gray-500"}`}>
                    {c.name}
                  </span>
                </button>
              );
            })}

            {canIncident && (<button
              onClick={() => setIsIncidentMode(true)}
              className="relative flex flex-col items-center rounded-2xl border border-red-700 pt-2 pb-2 px-1 overflow-hidden bg-gradient-to-l from-amber-100 to-red-100"
            >
              <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
                <div className="absolute -left-2 -top-2 w-9 h-9 rotate-45 rounded-md bg-red-900/[0.06]" />
                <div className="absolute -right-2 -bottom-2 w-9 h-9 rotate-45 rounded-md bg-red-900/[0.06]" />
              </div>
              <div className="flex items-center justify-center h-7 shrink-0" aria-hidden="true">
                <div className="w-6 h-6 rotate-45 rounded-md border bg-red-50 border-red-400 flex items-center justify-center">
                  <AlertTriangle size={12} className="-rotate-45 text-red-600" />
                </div>
              </div>
              <span className="text-[10.5px] font-bold text-center leading-tight mt-1 text-red-800">بلاغ حادث</span>
              <span className="text-[9px] text-center leading-tight text-red-700/70">Incident</span>
            </button>)}
          </div>
        </div>
      )}

      {selectedCategoryId && (fieldsByCategory[selectedCategoryId] ?? []).length > 0 && (
        <div className="mb-4 p-2.5 rounded-xl bg-gradient-to-l from-brand-sky-soft/40 to-brand-lime-soft/40 border border-dashed border-brand-900/30">
          <p className="text-[9.5px] text-gray-500 mb-2">حقول خاصة بهذا القسم:</p>
          <div className="flex flex-col gap-2.5">
            {fieldsByCategory[selectedCategoryId].map((f) => (
              <div key={f.id}>
                <label className="text-[10.5px] text-gray-500 mb-1 block">
                  {f.label_ar}{f.required && <span className="text-red-400">*</span>}
                </label>
                {f.field_type === "select" || f.field_type === "status" ? (
                  <select
                    value={String(customValues[f.field_key] ?? "")}
                    onChange={(e) => setCustomValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                    className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white"
                  >
                    <option value="">—</option>
                    {normalizeFieldOptions(f.options).map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : f.field_type === "checkbox" ? (
                  <input
                    type="checkbox"
                    checked={!!customValues[f.field_key]}
                    onChange={(e) => setCustomValues((v) => ({ ...v, [f.field_key]: e.target.checked }))}
                    className="w-4 h-4 rounded accent-brand-900"
                  />
                ) : f.field_type === "textarea" ? (
                  <textarea
                    rows={2}
                    value={String(customValues[f.field_key] ?? "")}
                    onChange={(e) => setCustomValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                    className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 resize-none"
                  />
                ) : (
                  <input
                    type={f.field_type === "number" ? "number" : f.field_type === "date" ? "date" : f.field_type === "time" ? "time" : "text"}
                    value={String(customValues[f.field_key] ?? "")}
                    onChange={(e) => setCustomValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                    className="w-full text-sm border border-gray-200 rounded-lg px-2.5 py-1.5"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3">
          <p className="text-xs text-red-700">{error}</p>
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={saving}
        className={`w-full text-sm font-bold py-3 rounded-xl disabled:opacity-50 transition-colors ${
          justSaved ? "bg-emerald-600 text-white" : "bg-brand-900 text-white hover:bg-brand-800"
        }`}
      >
        {saving ? "جارٍ التسجيل..." : justSaved ? "✓ تم التسجيل" : "تسجيل"}
      </button>
      </div>
    </div>
  );
}
