"use client";

import { useRef,useState } from "react";
import { Trash2,Send,CheckCircle2,Pencil,Download,Sun,Moon,Users } from "lucide-react";
import type { TrainingSession } from "@/lib/utils/training";

const GRADIENT = { background: "linear-gradient(to left, #7EC6EE, #CEDA51)" };

export default function TrainingSessionCard({
  session,
  onDelete,
  onEdit,
  onSendReport,
  onExportPdf,
  sending,
  exporting,
  forExport = false,
}: {
  session: TrainingSession;
  onDelete?: () => void;
  onEdit?: () => void;
  onSendReport?: () => void;
  onExportPdf?: () => void;
  sending?: boolean;
  exporting?: boolean;
  forExport?: boolean;
}) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  const topicLabel = session.topic?.lesson_title ?? session.topic?.name_ar ?? session.custom_topic_text ?? "—";
  const dateLabel = new Date(session.session_date).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
  const isDay = session.shift === "day";
  const hasPhotos = session.photos.length > 0;
  const hasTools = !forExport && !!(onDelete || onEdit || onSendReport || onExportPdf);

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (el.clientWidth === 0) return;
    setPhotoIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  const captionLine = <p className="text-[14.5px] font-bold text-gray-900 leading-relaxed">{topicLabel}</p>;

  const infoLine = (
    <div className="flex items-start justify-between mt-1.5 gap-2">
      <div className="flex items-center gap-1.5 flex-wrap pt-[1px]">
        <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full text-brand-900 font-medium" style={GRADIENT}>
          {isDay ? <Sun size={11} className="shrink-0" /> : <Moon size={11} className="shrink-0" />}
          {isDay ? "الوردية النهارية" : "الوردية الليلية"}
        </span>
        <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full text-gray-500">
          <Users size={11} className="shrink-0" />
          {session.attendee_count} حاضر
        </span>
      </div>
      {!hasPhotos && !forExport && (
        <span className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0 bg-amber-50 text-amber-600">⚠ بدون صور</span>
      )}
      {session.report_sent_at && (
        <span className="text-[10px] px-1.5 py-0.5 rounded-full shrink-0 bg-emerald-50 text-emerald-600">اتبعت تقرير النجاح</span>
      )}
    </div>
  );

  const metaLine = (
    <div className="flex items-center gap-1 mt-1.5 text-[10px] text-gray-400">
      <span>بواسطة {session.trainer_name}</span>
      <span>·</span>
      <span>{dateLabel}</span>
    </div>
  );

  const notesLine = session.notes && (
    <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">{session.notes}</p>
  );

  const toolsRow = hasTools && (
    <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-gray-50">
      <div className="flex items-center gap-2">
        {onSendReport && (
          <button
            onClick={onSendReport}
            disabled={sending}
            className="flex items-center gap-1.5 h-[30px] px-2.5 rounded-full border border-gray-200 text-brand-900 disabled:opacity-50"
          >
            {session.report_sent_at ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Send size={13} />}
            <span className="text-[10.5px] font-medium">{sending ? "جاري الإرسال..." : "تقرير نجاح"}</span>
          </button>
        )}
        {onExportPdf && (
          <button
            onClick={onExportPdf}
            disabled={exporting}
            aria-label="تنزيل PDF"
            className="w-[30px] h-[30px] rounded-full border border-gray-200 text-gray-500 flex items-center justify-center hover:bg-gray-50 disabled:opacity-50"
          >
            <Download size={13} />
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5">
        {onEdit && (
          <button onClick={onEdit} aria-label="تعديل" className="w-[30px] h-[30px] rounded-full border border-gray-200 text-gray-500 flex items-center justify-center hover:bg-gray-50">
            <Pencil size={13} />
          </button>
        )}
        {onDelete && (
          <button onClick={onDelete} aria-label="حذف" className="w-[30px] h-[30px] rounded-full border border-red-200 text-red-500 flex items-center justify-center hover:bg-red-50">
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </div>
  );

  if (!hasPhotos) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-3" dir="rtl">
        {captionLine}
        {infoLine}
        {notesLine}
        {toolsRow}
        {metaLine}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden" dir="rtl">
      <div className="relative">
        <div ref={scrollRef} dir="ltr" onScroll={handleScroll} className="flex overflow-x-auto snap-x snap-mandatory">
          {session.photos.map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i}
              src={url}
              alt=""
              crossOrigin={forExport ? "anonymous" : undefined}
              className="w-full aspect-square object-cover shrink-0 snap-center"
            />
          ))}
        </div>
        {session.photos.length > 1 && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
            {session.photos.map((_, i) => (
              <span key={i} className={`w-1.5 h-1.5 rounded-full transition-colors ${i === photoIndex ? "bg-white" : "bg-white/40"}`} />
            ))}
          </div>
        )}
        <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm text-white bg-black/50 flex items-center gap-1">
          {isDay ? <Sun size={11} /> : <Moon size={11} />} {isDay ? "الوردية النهارية" : "الوردية الليلية"}
        </span>
        {session.photos.length > 1 && (
          <span className="absolute top-2 left-2 text-[10px] bg-black/50 text-white px-2 py-0.5 rounded-full backdrop-blur-sm">
            {photoIndex + 1}/{session.photos.length}
          </span>
        )}
      </div>
      <div className="px-3 py-2">
        {captionLine}
        {infoLine}
        {notesLine}
        {toolsRow}
        {metaLine}
      </div>
    </div>
  );
}
