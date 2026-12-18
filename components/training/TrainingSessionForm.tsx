"use client";

import { useState,useEffect,useCallback,useRef } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { X,Camera,Loader2,BookOpen,ImagePlus,Images,Plus } from "lucide-react";
import {
fetchTrainingTopics,
uploadTrainingPhoto,
addTrainingSession,
updateTrainingSession,
fetchCurrentUserId,
type TrainingTopic,
type TrainingType,
type TrainingShift,
type TrainingSession,
} from "@/lib/utils/training";
import LessonViewer from "@/components/training/LessonViewer";

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const MAX_PHOTOS = 6;
const EventPhotoPicker = dynamic(() => import("@/components/monthly-report/EventPhotoPicker"), { ssr: false });

export default function TrainingSessionForm({
  siteId,
  trainingType,
  operatorId,
  initialSession,
  onSaved,
  onClose,
}: {
  siteId: string;
  trainingType: TrainingType;
  operatorId?: string | null;
  initialSession?: TrainingSession;
  onSaved: (session: TrainingSession) => void;
  onClose: () => void;
}) {
  const supabase = createClient();
  const desk = false;
  const isEdit = !!initialSession;
  const [topics, setTopics] = useState<TrainingTopic[]>([]);
  const [topicId, setTopicId] = useState<string>(initialSession?.topic_id ?? "");
  const [customTopic, setCustomTopic] = useState(initialSession?.custom_topic_text ?? "");
  const [sessionDate, setSessionDate] = useState(() => initialSession?.session_date ?? localToday());
  const [shift, setShift] = useState<TrainingShift>(initialSession?.shift ?? "day");
  const [trainerName, setTrainerName] = useState(initialSession?.trainer_name ?? "");
  const [attendeeCount, setAttendeeCount] = useState(initialSession ? String(initialSession.attendee_count) : "");
  const [notes, setNotes] = useState(initialSession?.notes ?? "");
  const [photos, setPhotos] = useState<{ localUrl: string; remoteUrl: string | null; uploading: boolean }[]>(
    (initialSession?.photos ?? []).map((url) => ({ localUrl: url, remoteUrl: url, uploading: false }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showLesson, setShowLesson] = useState(false);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [eventPicker, setEventPicker] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    fetchTrainingTopics(supabase, trainingType).then(setTopics);
  }, [trainingType]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedTopic = topics.find((t) => t.id === topicId) ?? null;

  const handlePhotoPick = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      if (files.length === 0) return;
      e.target.value = "";

      const remaining = MAX_PHOTOS - photos.length;
      if (remaining <= 0) {
        setError(`أقصى عدد صور ${MAX_PHOTOS}`);
        return;
      }
      const accepted = files.slice(0, remaining);
      const startIndex = photos.length;
      setPhotos((prev) => [...prev, ...accepted.map((f) => ({ localUrl: URL.createObjectURL(f), remoteUrl: null, uploading: true }))]);

      await Promise.all(
        accepted.map(async (file, i) => {
          const url = await uploadTrainingPhoto(supabase, file);
          setPhotos((prev) => {
            const next = [...prev];
            const idx = startIndex + i;
            if (next[idx]) next[idx] = { ...next[idx], remoteUrl: url, uploading: false };
            return next;
          });
        })
      );
    },
    [photos.length] // eslint-disable-line react-hooks/exhaustive-deps
  );

  function removePhoto(index: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  }

  function addEventPhotos(urls: string[]) {
    const room = MAX_PHOTOS - photos.length;
    setPhotos((prev) => [...prev, ...urls.slice(0, Math.max(0, room)).map((u) => ({ localUrl: u, remoteUrl: u, uploading: false }))]);
    setEventPicker(false);
  }

  async function handleSubmit() {
    if (!topicId && !customTopic.trim()) {
      setError("اختر موضوع من القايمة أو اكتب موضوع");
      return;
    }
    if (!trainerName.trim()) {
      setError("اسم القائم بالتدريب مطلوب");
      return;
    }
    const count = Number(attendeeCount);
    if (!attendeeCount || Number.isNaN(count) || count < 0) {
      setError("عدد الحضور مطلوب");
      return;
    }
    setSaving(true);
    setError("");
    const photoUrls = photos.map((p) => p.remoteUrl).filter((u): u is string => Boolean(u));
    const saved = isEdit
      ? await updateTrainingSession(supabase, initialSession!.id, {
          topicId: topicId || null,
          customTopicText: topicId ? null : customTopic.trim(),
          sessionDate,
          shift,
          trainerName: trainerName.trim(),
          attendeeCount: count,
          notes: notes.trim() || null,
          photos: photoUrls,
        })
      : await addTrainingSession(supabase, {
          siteId,
          trainingType,
          topicId: topicId || null,
          customTopicText: topicId ? null : customTopic.trim(),
          sessionDate,
          shift,
          trainerName: trainerName.trim(),
          attendeeCount: count,
          notes: notes.trim() || null,
          photos: photoUrls,
          operatorId: operatorId ?? null,
          createdBy: await fetchCurrentUserId(supabase),
        });
    setSaving(false);
    if (!saved) {
      setError("حصل خطأ أثناء الحفظ، حاول تاني");
      return;
    }
    onSaved(saved);
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className={`relative bg-white w-full ${desk ? "max-w-2xl" : "max-w-md"} rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col shadow-xl`}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
          <h3 className="font-semibold text-gray-900">
            {isEdit ? "تعديل جلسة " : "تسجيل جلسة "}{trainingType === "field" ? "تدريب ميداني" : "تدريب أمن وسلامة"}
          </h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100">{error}</p>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">الموضوع</label>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
            >
              <option value="">— موضوع حر —</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>{t.name_ar}</option>
              ))}
            </select>
            {selectedTopic?.outline_text && (
              <p className="text-[11px] text-gray-400 mt-1.5 leading-relaxed whitespace-pre-line">
                {selectedTopic.outline_text}
              </p>
            )}
            {selectedTopic?.lesson_content && (
              <button
                type="button"
                onClick={() => setShowLesson(true)}
                className="flex items-center gap-1.5 text-xs font-medium text-brand-700 mt-2"
              >
                <BookOpen size={14} /> افتح محتوى الدرس الكامل
              </button>
            )}
            {!topicId && (
              <input
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                placeholder="اكتب موضوع الجلسة"
                className="w-full mt-2 border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">التاريخ</label>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">الوردية</label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setShift("day")}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium border ${shift === "day" ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-600 border-gray-200"}`}
                >
                  ☀️ الوردية النهارية
                </button>
                <button
                  type="button"
                  onClick={() => setShift("night")}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium border ${shift === "night" ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-600 border-gray-200"}`}
                >
                  🌙 الوردية الليلية
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">القائم بالتدريب</label>
              <input
                value={trainerName}
                onChange={(e) => setTrainerName(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">عدد الحضور</label>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={attendeeCount}
                onChange={(e) => setAttendeeCount(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">ملاحظات (اختياري)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">صور</label>
            <div className="flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <div key={i} className={`relative ${desk ? "w-24 h-24" : "w-16 h-16"} rounded-lg overflow-hidden border border-gray-200`}>
                  <img src={p.localUrl} alt="" className="w-full h-full object-cover" />
                  {p.uploading && (
                    <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                      <Loader2 size={16} className="text-white animate-spin" />
                    </div>
                  )}
                  <button
                    onClick={() => removePhoto(i)}
                    className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center"
                  >
                    <X size={10} className="text-white" strokeWidth={2.5} />
                  </button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <button
                  type="button"
                  onClick={() => (desk ? galleryRef.current?.click() : setPhotoSheet(true))}
                  className={`${desk ? "w-24 h-24" : "w-16 h-16"} rounded-lg border-2 border-dashed border-gray-200 flex flex-col items-center justify-center gap-0.5 text-gray-400 active:scale-95 transition-transform`}
                >
                  <Plus size={18} />
                  <span className="text-[9px]">إضافة</span>
                </button>
              )}
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoPick} />
              <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoPick} />
            </div>
            <p className="text-[10.5px] text-gray-400 mt-1.5">حتى {MAX_PHOTOS} صور</p>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-gray-100 bg-gray-50 flex gap-2 shrink-0">
          <button
            onClick={handleSubmit}
            disabled={saving}
            className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "جاري الحفظ..." : isEdit ? "حفظ التعديلات" : "حفظ الجلسة"}
          </button>
          <button
            onClick={onClose}
            aria-label="إلغاء"
            className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"
          >
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {showLesson && selectedTopic && (
        <LessonViewer topic={selectedTopic} onClose={() => setShowLesson(false)} />
      )}

      {mounted && photoSheet && createPortal(
        <div dir="rtl" className="fixed inset-0 z-[95] flex flex-col justify-end" onClick={() => setPhotoSheet(false)}>
          <div className="absolute inset-0 bg-black/55" />
          <div className="relative bg-white rounded-t-3xl px-5 pt-3 pb-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-center pb-3"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[16px] font-bold text-brand-900">إضافة صور</h3>
              <button onClick={() => setPhotoSheet(false)} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center">
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
            <div className="flex flex-col gap-2">
              <button type="button" onClick={() => { setPhotoSheet(false); cameraRef.current?.click(); }} className="flex items-center gap-3 rounded-2xl border border-gray-200 px-4 py-3.5 text-right active:scale-[0.99] transition-transform">
                <Camera size={20} className="text-brand-900 shrink-0" strokeWidth={1.75} />
                <span><span className="block text-[13.5px] font-medium text-gray-900">التقاط صورة</span><span className="block text-[11px] text-gray-400">تصوير مباشر بالكاميرا</span></span>
              </button>
              <button type="button" onClick={() => { setPhotoSheet(false); galleryRef.current?.click(); }} className="flex items-center gap-3 rounded-2xl border border-gray-200 px-4 py-3.5 text-right active:scale-[0.99] transition-transform">
                <ImagePlus size={20} className="text-brand-900 shrink-0" strokeWidth={1.75} />
                <span><span className="block text-[13.5px] font-medium text-gray-900">من معرض الجهاز</span><span className="block text-[11px] text-gray-400">اختيار صور محفوظة على الهاتف أو الحاسوب</span></span>
              </button>
              <button type="button" onClick={() => { setPhotoSheet(false); setEventPicker(true); }} className="flex items-center gap-3 rounded-2xl border border-gray-200 px-4 py-3.5 text-right active:scale-[0.99] transition-transform">
                <Images size={20} className="text-brand-900 shrink-0" strokeWidth={1.75} />
                <span><span className="block text-[13.5px] font-medium text-gray-900">من صور الأحداث</span><span className="block text-[11px] text-gray-400">صور سبق تسجيلها في أحداث الموقع</span></span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {mounted && eventPicker && createPortal(
        <EventPhotoPicker
          supabase={supabase}
          siteId={siteId}
          year={Number(sessionDate.slice(0, 4))}
          month={Number(sessionDate.slice(5, 7))}
          max={Math.max(1, MAX_PHOTOS - photos.length)}
          exclude={photos.map((p) => p.remoteUrl).filter((u): u is string => !!u)}
          onPick={addEventPhotos}
          onClose={() => setEventPicker(false)}
        />,
        document.body
      )}
    </div>
  );
}
