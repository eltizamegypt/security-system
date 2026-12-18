"use client";

import { X,BookOpen } from "lucide-react";
import type { TrainingTopic } from "@/lib/utils/training";
import { parseLessonContent } from "@/lib/utils/lessonContent";

function renderContent(raw: string) {
  return parseLessonContent(raw).map((block, i) => {
    if (block.type === "heading") {
      return (
        <h3 key={i} className="text-[15px] font-bold text-brand-900 mt-5 mb-2 first:mt-0">
          {block.text}
        </h3>
      );
    }
    if (block.type === "bullets") {
      return (
        <ul key={i} className="list-disc pr-5 space-y-1.5 mb-3">
          {block.items.map((it, j) => (
            <li key={j} className="text-[13px] text-gray-700 leading-relaxed">{it}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={i} className="text-[13px] text-gray-700 leading-relaxed mb-3">
        {block.text}
      </p>
    );
  });
}

export default function LessonViewer({ topic, onClose }: { topic: TrainingTopic; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col shadow-xl">
        <div className="flex items-start justify-between px-5 py-4 border-b border-gray-100 shrink-0 bg-brand-900 rounded-t-2xl sm:rounded-t-2xl">
          <div className="flex items-start gap-2 text-white min-w-0">
            <BookOpen size={16} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-sm truncate">{topic.lesson_title ?? topic.name_ar}</h3>
              {topic.lesson_title && <p className="text-[10.5px] text-white/60 mt-0.5">الموضوع: {topic.name_ar}</p>}
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-white shrink-0">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {topic.lesson_content ? (
            renderContent(topic.lesson_content)
          ) : (
            <p className="text-sm text-gray-400 text-center py-10">محتوى الدرس لسه مش مكتوب لهذا الموضوع</p>
          )}
        </div>
      </div>
    </div>
  );
}
