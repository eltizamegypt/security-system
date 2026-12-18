"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Info,X } from "lucide-react";

const PLACES = [
  ["التمام الشهري", "«تعديل الجدول» (على اللابتوب): خانة واحدة أو صف كامل."],
  ["مراجعة التمام", "«تعديل يوم»، ثم اختيار اليوم والوردية."],
  ["اعتماد التمام", "اختيار اليوم، ثم زر التعديل في تفاصيله."],
  ["الموبايل", "زر العين على كارت التمام، ثم «تعديل الأرقام»."],
];
const RULES = [
  "التعديل لوردية محددة (نهارية أو ليلية).",
  "الرقم من صفر حتى المطلوب.",
  "اليوم غير المسجّل يُسجَّل أولًا من التسجيل بأثر رجعي.",
  "سبب التعديل إلزامي.",
  "يُسجَّل التعديل باسمك، ويصل إشعار للإدارة إذا كان اليوم معتمدًا.",
  "تُلغى علامة «تمت المراجعة» للشهر المعدَّل.",
];

export default function EditHelpButton({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="طريقة تعديل التمام" title="طريقة تعديل التمام"
        className={`w-9 h-9 rounded-full border border-gray-300 bg-white text-brand-900 inline-flex items-center justify-center shrink-0 hover:bg-gray-50 ${className}`}>
        <Info size={17} />
      </button>
      {open && createPortal(
        <div dir="rtl" className="fixed inset-0 z-[180] flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/55" />
          <div role="dialog" aria-label="طريقة تعديل التمام" className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl bg-white p-5 text-right" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-3">
              <h3 className="flex-1 text-[15px] font-extrabold text-brand-900">طريقة تعديل التمام</h3>
              <button onClick={() => setOpen(false)} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-red-500 text-white flex items-center justify-center"><X size={16} strokeWidth={2.5} /></button>
            </div>
            <p className="text-[12px] font-bold text-gray-500 mb-1">من أين</p>
            <ul className="mb-4">{PLACES.map(([a, b]) => <li key={a} className="py-1.5 border-b border-gray-100 text-[12.5px] leading-6 text-gray-700"><b className="text-brand-900">{a}:</b> {b}</li>)}</ul>
            <p className="text-[12px] font-bold text-gray-500 mb-1">الضوابط</p>
            <ul className="list-disc pr-5 space-y-1">{RULES.map((r) => <li key={r} className="text-[12.5px] leading-6 text-gray-700">{r}</li>)}</ul>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
