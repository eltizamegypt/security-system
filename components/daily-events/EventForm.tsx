"use client";

import { useState,useEffect,useCallback } from "react";
import { Camera,ImagePlus,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useActiveOperator } from "@/components/opc/ActiveOperatorProvider";
import { entryTimeForOperationalDate } from "@/lib/utils/operationalDay";
import {
ReportCategory,
DailyReportEntry,
counterFieldsFor,
getCurrentAppUserId,
findOrCreateDailyReport,
uploadEventPhoto,
attachPhotosToEntry,
CategoryField,
fetchCategoryFields,
type EntryEditPatch,
} from "@/lib/utils/dailyEvents";

export default function EventForm({
  category,
  siteId,
  operationalDate,
  initialEntry,
  onSaved,
  onCancel,
}: {
  category: ReportCategory;
  siteId: string;
  operationalDate: string;
  initialEntry?: DailyReportEntry;
  onSaved: (patch?: EntryEditPatch) => void;
  onCancel: () => void;
}) {
  const supabase = createClient();
  const { operatorId } = useActiveOperator();
  const isEdit = !!initialEntry;
  const isCounter = category.section_kind === "counter";

  const [description, setDescription] = useState(initialEntry?.description ?? "");
  const [counterValues, setCounterValues] = useState<Record<string, number>>(
    (initialEntry?.counter_payload as Record<string, number>) ?? {}
  );
  const [photos, setPhotos] = useState<{ localUrl: string; remoteUrl: string | null; uploading: boolean; attachmentId?: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [dbFields, setDbFields] = useState<CategoryField[]>([]);
  const [recentDescriptions, setRecentDescriptions] = useState<string[]>([]);
  const [preloadedUserId, setPreloadedUserId] = useState<string | null>(null);
  const [preloadedReportId, setPreloadedReportId] = useState<string | null>(null);

  useEffect(() => {
    getCurrentAppUserId(supabase).then(setPreloadedUserId);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isEdit) return;
    let cancelled = false;
    setPreloadedReportId(null);
    supabase
      .from("daily_reports")
      .select("id")
      .eq("site_id", siteId)
      .eq("operational_date", operationalDate)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setPreloadedReportId((data?.id as string | undefined) ?? null); });
    return () => { cancelled = true; };
  }, [siteId, operationalDate, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSuggestions = useCallback(async () => {
    const { data } = await supabase
      .from("daily_report_entries")
      .select("description")
      .eq("report_category_id", category.id)
      .order("created_at", { ascending: false })
      .limit(40);

    const descs: string[] = [];
    (data ?? []).forEach((r: { description: string | null }) => {
      if (r.description && !descs.includes(r.description) && descs.length < 6) descs.push(r.description);
    });
    setRecentDescriptions(descs);
  }, [category.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isCounter) loadSuggestions();
  }, [isCounter, loadSuggestions]);

  useEffect(() => {
    if (!initialEntry) return;
    supabase
      .from("attachments")
      .select("id, file_url")
      .eq("entity_type", "daily_report_entry")
      .eq("entity_id", initialEntry.id)
      .order("created_at", { ascending: true })
      .then(({ data }) => {
        const existing = ((data ?? []) as { id: string; file_url: string }[]).map((a) => ({
          localUrl: a.file_url,
          remoteUrl: a.file_url,
          uploading: false,
          attachmentId: a.id,
        }));
        if (existing.length > 0) setPhotos((prev) => [...existing, ...prev]);
      });
  }, [initialEntry]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchCategoryFields(supabase, category.id).then(setDbFields);
  }, [category.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function counterVal(key: string): number {
    return counterValues[key] ?? 0;
  }
  function setCounterVal(key: string, val: number) {
    setCounterValues((prev) => ({ ...prev, [key]: Math.max(0, val) }));
  }

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    e.target.value = "";

    const MAX_PHOTOS = 6;
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`أقصى عدد صور للحدث الواحد ${MAX_PHOTOS} صور`);
      return;
    }
    const accepted = files.slice(0, remaining);
    if (files.length > remaining) {
      setError(`أقصى عدد صور للحدث الواحد ${MAX_PHOTOS} صور — اتقبل أول ${remaining}`);
    } else {
      setError("");
    }

    const startIndex = photos.length;
    const localEntries = accepted.map((f) => ({ localUrl: URL.createObjectURL(f), remoteUrl: null, uploading: true }));
    setPhotos((prev) => [...prev, ...localEntries]);

    await Promise.all(
      accepted.map(async (file, i) => {
        const url = await uploadEventPhoto(supabase, file);
        setPhotos((prev) => {
          const next = [...prev];
          const idx = startIndex + i;
          if (next[idx]) next[idx] = { ...next[idx], remoteUrl: url, uploading: false };
          return next;
        });
      })
    );
  }

  async function removePhoto(index: number) {
    const photo = photos[index];
    if (photo.attachmentId) {
      await supabase.from("attachments").delete().eq("id", photo.attachmentId);
    }
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    if (photos.some((p) => p.uploading)) {
      setError("استنى الصور تخلص رفعها أول");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const userId = preloadedUserId ?? await getCurrentAppUserId(supabase);

      if (isEdit && initialEntry) {
        const newDescription = isCounter ? initialEntry.description : (description || null);
        const newCounter = isCounter ? counterValues : null;
        const payload: Record<string, unknown> = isCounter
          ? { counter_payload: counterValues }
          : { description: description || null };

        const { error: updErr } = await supabase.from("daily_report_entries").update(payload).eq("id", initialEntry.id);

        if (updErr) {
          setError(updErr.message);
          setSaving(false);
          return;
        }

        const newUrls = photos.filter((p) => !p.attachmentId).map((p) => p.remoteUrl).filter((u): u is string => !!u);
        if (newUrls.length > 0) {
          attachPhotosToEntry(supabase, initialEntry.id, newUrls, userId).then(() => onSaved()).catch(() => {});
        }

        onSaved({
          id: initialEntry.id,
          description: newDescription,
          counterPayload: newCounter,
          addedPhotoUrls: newUrls,
        });
        return;
      }

      const report = preloadedReportId
        ? { id: preloadedReportId }
        : await findOrCreateDailyReport(supabase, siteId, operationalDate);
      if (!report) {
        setError("تعذر إنشاء تقرير اليوم، حاول مرة أخرى");
        setSaving(false);
        return;
      }
      if (!preloadedReportId) setPreloadedReportId(report.id);

      const { data: inserted, error: insErr } = await supabase
        .from("daily_report_entries")
        .insert({
          daily_report_id: report.id,
          report_category_id: category.id,
          section_kind: category.section_kind,
          entry_time: entryTimeForOperationalDate(operationalDate),
          description: isCounter ? null : description || null,
          reporter_id: userId,
          operator_id: operatorId,
          entry_status: isCounter ? null : "DONE",
          counter_payload: isCounter ? counterValues : null,
          included_in_report: true,
          include_in_monthly_report: true,
        })
        .select("id")
        .single();

      if (insErr || !inserted) {
        setError(insErr?.message ?? "فشل حفظ الحدث، حاول مرة أخرى");
        setSaving(false);
        return;
      }

      const photoUrls = photos.map((p) => p.remoteUrl).filter((u): u is string => !!u);
      if (photoUrls.length > 0) {
        attachPhotosToEntry(supabase, inserted.id, photoUrls, userId).then(() => onSaved()).catch(() => {});
      }

      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }

    setSaving(false);
  }

  return (
    <div dir="rtl" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm font-bold text-gray-800">{category.name_ar}</span>
        <button onClick={onCancel} className="text-gray-400 text-sm">إغلاق ✕</button>
      </div>

      {!isCounter && (
        <>
          <div className="mb-3">
            <label className="text-xs text-gray-500 block mb-1.5">الوصف</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اكتب وصف الحدث"
              className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-200"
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
            <label className="text-xs text-gray-500 block mb-1.5">الصور</label>
            <div className="flex gap-2">
              <label className={`flex-1 flex items-center justify-center gap-1.5 text-xs border border-gray-200 rounded-xl py-2.5 ${photos.length >= 6 ? "opacity-40 pointer-events-none" : "cursor-pointer hover:bg-gray-50"}`}>
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 6} />
                <Camera size={15} strokeWidth={1.75} /> تصوير
              </label>
              <label className={`flex-1 flex items-center justify-center gap-1.5 text-xs border border-gray-200 rounded-xl py-2.5 ${photos.length >= 6 ? "opacity-40 pointer-events-none" : "cursor-pointer hover:bg-gray-50"}`}>
                <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoPick} disabled={photos.length >= 6} />
                <ImagePlus size={15} strokeWidth={1.75} /> رفع من المعرض
              </label>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">{photos.length}/6 صور</p>
            {photos.length > 0 && (
              <div className="grid grid-cols-4 gap-2 mt-2">
                {photos.map((p, i) => (
                  <div key={i} className="relative w-full aspect-square rounded-lg overflow-hidden border border-gray-200">
                    <img src={p.localUrl} alt="" className={`w-full h-full object-cover ${p.uploading ? "opacity-50" : ""}`} />
                    {p.uploading && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      </div>
                    )}
                    {!p.uploading && (
                      <button
                        onClick={() => removePhoto(i)}
                        className="absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-black/60 rounded-full flex items-center justify-center"
                        aria-label="حذف الصورة"
                      >
                        <X size={11} className="text-white" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {isCounter && (
        <div className="flex flex-col gap-3 mb-4">
          {(dbFields.length > 0 ? dbFields.map((f) => ({ key: f.field_key, label: f.label_ar })) : counterFieldsFor(category.code)).map((f) => (
            <div key={f.key} className="flex items-center justify-between">
              <span className="text-sm text-gray-700">{f.label}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCounterVal(f.key, counterVal(f.key) - 1)}
                  className="w-9 h-9 rounded-lg border-2 border-gray-200 text-gray-600 font-bold"
                >
                  −
                </button>
                <input
                  type="number"
                  value={counterVal(f.key)}
                  onChange={(e) => setCounterVal(f.key, parseInt(e.target.value || "0", 10))}
                  className="w-16 text-center text-sm border border-gray-200 rounded-lg py-1.5"
                />
                <button
                  onClick={() => setCounterVal(f.key, counterVal(f.key) + 1)}
                  className="w-9 h-9 rounded-lg border-2 border-gray-200 text-gray-600 font-bold"
                >
                  +
                </button>
              </div>
            </div>
          ))}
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
        className="w-full bg-blue-600 text-white text-sm font-bold py-3 rounded-xl hover:bg-blue-700 disabled:bg-blue-300"
      >
        {saving ? "جارٍ الحفظ..." : isEdit ? "حفظ التعديل" : "تسجيل الحدث"}
      </button>
    </div>
  );
}
