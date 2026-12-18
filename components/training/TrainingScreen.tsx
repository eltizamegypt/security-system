"use client";

import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { useState,useEffect,useCallback,useRef } from "react";
import { fetchSiteLogoForLight } from "@/lib/utils/logos";
import { createClient } from "@/lib/supabase/client";
import { Plus,BookOpen,X,Eye } from "lucide-react";
import {
fetchTrainingSessions,
deleteTrainingSession,fetchTrainingTopics,
fetchTrainingTopicById,
type TrainingSession,
type TrainingType,
type TrainingTopic
} from "@/lib/utils/training";
import TrainingSessionForm from "@/components/training/TrainingSessionForm";
import TrainingSessionCard from "@/components/training/TrainingSessionCard";
import LessonViewer from "@/components/training/LessonViewer";
import TrainingReportVisual,{ type TrainingReportData } from "@/components/training/TrainingReportVisual";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

export default function TrainingScreen({ siteId, siteName, operatorId }: { siteId: string; siteName: string; operatorId?: string | null }) {
  const supabase = createClient();
  const [trainingType, setTrainingType] = useState<TrainingType>("field");
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const { can } = useScreenAccess();
  const [editingSession, setEditingSession] = useState<TrainingSession | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const exportRef = useRef<HTMLDivElement>(null);
  const [exportData, setExportData] = useState<TrainingReportData | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [libraryTopics, setLibraryTopics] = useState<TrainingTopic[]>([]);
  const [openTopic, setOpenTopic] = useState<TrainingTopic | null>(null);
  const [previewData, setPreviewData] = useState<TrainingReportData | null>(null);
  const [siteLogoUrl, setSiteLogoUrl] = useState<string | null>(null);
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });

  const load = useCallback(async () => {
    setLoading(true);
    setSessions(await fetchTrainingSessions(supabase, siteId, trainingType, monthCursor));
    setLoading(false);
  }, [siteId, trainingType, monthCursor]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  useLiveRefresh({
    name: "training-sessions",
    tables: [{ table: "training_sessions", filter: `site_id=eq.${siteId}` }],
    onRefresh: async () => { setSessions(await fetchTrainingSessions(supabase, siteId, trainingType, monthCursor)); },
  });

  useEffect(() => {
    fetchSiteLogoForLight(supabase, siteId).then(setSiteLogoUrl);
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openLibrary() {
    setLibraryTopics(await fetchTrainingTopics(supabase, trainingType));
    setShowLibrary(true);
  }

  async function openPreview() {
    const topics = await fetchTrainingTopics(supabase, trainingType);
    const sample = topics.find((t) => t.lesson_content) ?? topics[0];
    setPreviewData({
      siteName,
      siteLogoUrl,
      trainingTypeLabel: trainingType === "field" ? "تدريب ميداني" : "تدريب أمن وسلامة",
      topicLabel: sample?.name_ar ?? "موضوع تجريبي",
      lessonTitle: sample?.lesson_title ?? sample?.name_ar ?? "عنوان درس تجريبي",
      sessionDateLabel: new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" }),
      shiftLabel: "☀️ الوردية النهارية",
      trainerName: "اسم القائم بالتدريب (معاينة)",
      attendeeCount: 12,
      notes: "هذه معاينة للتصميم — مش جلسة حقيقية.",
      lessonContent: sample?.lesson_content ?? null,
      photos: [],
    });
  }

  async function handleDelete(id: string) {
    if (!confirm("تأكيد حذف الجلسة؟")) return;
    await deleteTrainingSession(supabase, id);
    setSessions((prev) => prev.filter((s) => s.id !== id));
  }

  async function capturePdf(session: TrainingSession): Promise<string> {
    let lessonContent: string | null = null;
    let lessonTitle: string | null = null;
    if (session.topic_id) {
      const topic = await fetchTrainingTopicById(supabase, session.topic_id);
      lessonContent = topic?.lesson_content ?? null;
      lessonTitle = topic?.lesson_title ?? null;
    }
    const topicLabel = session.topic?.name_ar ?? session.custom_topic_text ?? "—";
    setExportData({
      siteName,
      siteLogoUrl,
      trainingTypeLabel: trainingType === "field" ? "تدريب ميداني" : "تدريب أمن وسلامة",
      topicLabel,
      lessonTitle: lessonTitle ?? session.topic?.lesson_title ?? topicLabel,
      sessionDateLabel: new Date(session.session_date).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" }),
      shiftLabel: session.shift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية",
      trainerName: session.trainer_name,
      attendeeCount: session.attendee_count,
      notes: session.notes,
      lessonContent,
      photos: session.photos,
    });
    await new Promise((r) => setTimeout(r, 120));
    if (!exportRef.current) throw new Error("تعذر تجهيز التقرير");
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(exportRef.current, { backgroundColor: "#ffffff", scale: 2, useCORS: true });
    const { canvasToPdfBase64 } = await import("@/lib/utils/incidentPdf");
    const dataUrl = await canvasToPdfBase64(canvas);
    setExportData(null);
    return dataUrl;
  }

  async function handleExportPdf(session: TrainingSession) {
    if (exportingId) return;
    setExportingId(session.id);
    setError("");
    try {
      const dataUrl = await capturePdf(session);
      const topicLabel = session.topic?.name_ar ?? session.custom_topic_text ?? "جلسة-تدريب";
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${topicLabel}-${session.session_date}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تجهيز الملف");
    }
    setExportingId(null);
  }

  const formOpen = adding || !!editingSession;

  return (
    <div dir="rtl" className="relative min-h-screen px-4 pt-5 pb-28">
      {!formOpen && (
        <>
          <h1 className="text-lg font-bold text-gray-900 mb-3">التدريب</h1>

          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setTrainingType("field")}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${trainingType === "field" ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-600"}`}
            >
              تدريب ميداني
            </button>
            <button
              onClick={() => setTrainingType("hse")}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium ${trainingType === "hse" ? "bg-brand-900 text-white" : "bg-white border border-gray-200 text-gray-600"}`}
            >
              أمن وسلامة
            </button>
          </div>

          <div className="flex items-center justify-center gap-3 mb-4">
            <button
              onClick={() => setMonthCursor((m) => (m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 }))}
              className="text-gray-500 text-lg px-2"
            >
              ›
            </button>
            <span className="text-sm font-medium text-gray-900">
              {new Date(monthCursor.year, monthCursor.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" })}
            </span>
            <button
              onClick={() => setMonthCursor((m) => (m.month === 12 ? { year: m.year + 1, month: 1 } : { year: m.year, month: m.month + 1 }))}
              className="text-gray-500 text-lg px-2"
            >
              ‹
            </button>
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg border border-red-100 mb-3">{error}</p>
          )}

          <div className="flex gap-2 mb-4">
            {can("training.create") && (
              <button
                onClick={() => setAdding(true)}
                className="flex-1 flex items-center justify-center gap-1.5 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium"
              >
                <Plus size={16} /> تسجيل جلسة تدريب
              </button>
            )}
            <button
              onClick={openLibrary}
              className="flex items-center justify-center gap-1.5 bg-white border border-gray-200 text-brand-900 px-4 py-2.5 rounded-xl text-sm font-medium"
            >
              <BookOpen size={16} /> مكتبة الدروس
            </button>
            <button
              onClick={openPreview}
              title="معاينة شكل تقرير النجاح"
              className="flex items-center justify-center gap-1.5 bg-white border border-gray-200 text-brand-900 px-4 py-2.5 rounded-xl text-sm font-medium"
            >
              <Eye size={16} />
            </button>
          </div>

          {loading ? (
            <p className="text-center text-gray-400 text-sm py-10">جارٍ التحميل...</p>
          ) : sessions.length === 0 ? (
            <p className="text-center text-gray-400 text-sm py-10">مفيش جلسات مسجّلة بعد</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((s) => (
                <TrainingSessionCard
                  key={s.id}
                  session={s}
                  onDelete={can("training.delete") ? () => handleDelete(s.id) : undefined}
                  onEdit={can("training.edit") ? () => setEditingSession(s) : undefined}
                  onExportPdf={can("training.export") ? () => handleExportPdf(s) : undefined}
                  sending={sendingId === s.id}
                  exporting={exportingId === s.id}
                />
              ))}
            </div>
          )}
        </>
      )}

      {formOpen && (
        <TrainingSessionForm
          siteId={siteId}
          trainingType={trainingType}
          operatorId={operatorId}
          initialSession={editingSession ?? undefined}
          onSaved={(session) => {
            setSessions((prev) => (editingSession ? prev.map((s) => (s.id === session.id ? session : s)) : [session, ...prev]));
            setAdding(false);
            setEditingSession(null);
          }}
          onClose={() => { setAdding(false); setEditingSession(null); }}
        />
      )}

      <div style={{ position: "fixed", top: -99999, left: -99999, width: 794, pointerEvents: "none" }}>
        <div ref={exportRef}>
          {exportData && <TrainingReportVisual data={exportData} />}
        </div>
      </div>

      {showLibrary && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowLibrary(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 shrink-0">
              <h3 className="font-semibold text-gray-900">مكتبة الدروس — {trainingType === "field" ? "تدريب ميداني" : "أمن وسلامة"}</h3>
              <button onClick={() => setShowLibrary(false)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
              {libraryTopics.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setOpenTopic(t)}
                  className="w-full flex items-center justify-between text-right bg-gray-50 hover:bg-gray-100 rounded-xl px-4 py-3"
                >
                  <span className="text-sm font-medium text-brand-900">{t.name_ar}</span>
                  <BookOpen size={15} className="text-gray-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {openTopic && <LessonViewer topic={openTopic} onClose={() => setOpenTopic(null)} />}

      {previewData && (
        <div className="fixed inset-0 z-[60] bg-black/60 overflow-y-auto" dir="rtl">
          <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-brand-900">
            <span className="text-white text-sm font-bold">معاينة تقرير النجاح</span>
            <button onClick={() => setPreviewData(null)} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-white">
              <X size={16} />
            </button>
          </div>
          <div className="py-6 flex justify-center">
            <div style={{ width: 794, maxWidth: "100%", background: "#fff", boxShadow: "0 4px 24px rgba(0,0,0,0.25)" }}>
              <TrainingReportVisual data={previewData} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
