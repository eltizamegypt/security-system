"use client";

import { useState } from "react";
import { Info,X,Pencil,Trash2,ArrowUpDown } from "lucide-react";
import { colorHex,FIELD_TYPE_LABELS } from "@/lib/utils/reportSheets";

export function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label="تعليمات"
        className="w-8 h-8 rounded-full bg-brand-50 text-brand-600 hover:bg-brand-100 flex items-center justify-center shrink-0"
      >
        <Info size={16} />
      </button>
      {open && <HelpModal onClose={() => setOpen(false)} />}
    </>
  );
}

function HelpImg({ src, caption }: { src: string; caption: string }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return (
    <figure className="my-2">
      <img src={src} alt={caption} onError={() => setOk(false)} className="w-full rounded-lg border border-gray-200" />
      <figcaption className="text-[10px] text-gray-400 mt-1 text-center">{caption}</figcaption>
    </figure>
  );
}

function HelpChip({ children }: { children: React.ReactNode }) {
  return <span className="inline-block text-[10.5px] bg-gray-100 text-gray-600 rounded-md px-1.5 py-0.5 m-0.5">{children}</span>;
}

function HelpStep({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <span className="w-5 h-5 rounded-full bg-brand-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{n}</span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-extrabold text-gray-800">{title}</p>
        <div className="text-[11.5px] text-gray-500 leading-relaxed mt-0.5 space-y-1.5">{children}</div>
      </div>
    </div>
  );
}

function MiniHeaderIllustration() {
  const cell = "border border-white/40 px-1.5 py-1 text-white text-center text-[9px] font-bold whitespace-nowrap";
  return (
    <div className="rounded-lg border border-gray-200 overflow-x-auto my-1.5">
      <table dir="rtl" className="border-collapse min-w-max">
        <tbody>
          <tr>
            <td rowSpan={2} className={cell} style={{ background: "#0E1A2C" }}>م</td>
            <td colSpan={2} className={cell} style={{ background: "#0E1A2C" }}>توقيت الحدث</td>
            <td colSpan={3} className={cell} style={{ background: "#0E1A2C" }}>مكان الحدث</td>
            <td rowSpan={2} className={cell} style={{ background: "#0E1A2C" }}>الوصف</td>
          </tr>
          <tr>
            <td className={cell} style={{ background: "#FF0000" }}>الساعة</td>
            <td className={cell} style={{ background: "#FFFF00", color: "#0E1A2C" }}>اليوم</td>
            <td className={cell} style={{ background: "#FFC000", color: "#0E1A2C" }}>المنطقة</td>
            <td className={cell} style={{ background: "#00B050", color: "#0E1A2C" }}>المبنى</td>
            <td className={cell} style={{ background: "#0070C0" }}>الوحدة</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function MiniFieldRow({ color, label, type, sys }: { color: string; label: string; type: string; sys?: boolean }) {
  return (
    <div className="flex items-center gap-2 bg-white rounded-lg border border-brand-100 px-2.5 py-1.5 my-1">
      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: colorHex(color) }} />
      <span className="flex-1 text-[11.5px] font-bold text-gray-800 truncate">{label}</span>
      {sys && <span className="text-[8px] font-bold text-brand-500 bg-brand-50 rounded px-1 py-0.5">أساسي</span>}
      <span className="text-[9px] text-gray-400">{type}</span>
      <Pencil size={11} className="text-gray-300" />
      <Trash2 size={11} className="text-red-300" />
    </div>
  );
}

function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0 border-b border-gray-100">
          <h3 className="text-[15px] font-extrabold text-brand-900">إزاي تظبّط شيتات التقرير</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90"><X size={15} strokeWidth={2.5} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <p className="text-[12px] text-gray-600 leading-relaxed bg-brand-50/60 rounded-xl px-3 py-2.5">
            كل <b>شيت</b> هنا = تاب في التقرير اليومي + شاشة تسجيل الحدث لمدير الموقع، وهو نفسه اللي بيطلع في <b>تصدير الإكسل</b>.
            كل <b>عمود</b> في الجدول = صف تقدر تعدّله. أي تعديل بيبان فورًا في <b>المعاينة</b> تحت.
          </p>

          <HelpStep n={1} title="تضيف أو تحذف شيت">
            <p>من قائمة الشيتات: زرار <b>«إضافة شيت جديد»</b> ثم اكتب الاسم واختار النوع:</p>
            <p>• <b>قائمة</b> — إدخالات فيها وصف وصور ومكان وتوقيت (زي الأعطال / الشكاوى).</p>
            <p>• <b>عدّاد</b> — أرقام بتتجمّع يوم بيوم شهريًا (زي حصر السيارات).</p>
            <p>الحذف (سلة المهملات) <b>بيأرشِف</b> الشيت — الإدخالات القديمة بتفضل، ومش بيتمسح نهائيًا.</p>
          </HelpStep>

          <HelpStep n={2} title="تضيف عمود">
            <p>افتح الشيت ثم زرار <b>«عمود»</b>. لكل عمود بتحدّد:</p>
            <p>• <b>الاسم</b> (زي «نوع البلاغ»).</p>
            <p>• <b>النوع</b>:</p>
            <div className="-mx-0.5">
              {Object.values(FIELD_TYPE_LABELS).map((v) => <HelpChip key={v}>{v}</HelpChip>)}
            </div>
            <p>«قائمة اختيار» و«حالة ملوّنة» بيطلبوا منك تكتب الاختيارات (سطر لكل اختيار).</p>
            <p>• <b>لون الهيدر</b> — لون خانة العنوان في الجدول والإكسل.</p>
            <p>• <b>إجباري</b> — لو مفعّل، مدير الموقع لازم يملاه.</p>
            <p>العمود الجديد بيتحط <b>بين «الوصف» و«المسئولية»</b> (نفس مكان الأعمدة الإضافية في الإكسل). حرّكه بالأسهم لو عايزه مكان تاني.</p>
            <MiniFieldRow color="#7EC6EE" label="نوع البلاغ" type="قائمة اختيار" />
            <HelpImg src="/help/report-sheets/add-column.png" caption="مودال إضافة عمود" />
          </HelpStep>

          <HelpStep n={3} title="تجمّع أعمدة تحت هيدر واحد">
            <p>زرار <b>«مجموعة»</b> = هيدر أب فوق كذا عمود — زي «مكان الحدث» فوق (المنطقة / المبنى / الوحدة).</p>
            <p>بعد ما تعمل المجموعة، استخدم <b>«عمود جوّه المجموعة»</b> لإضافة أعمدتها، أو من مودال العمود اختار «داخل مجموعة».</p>
            <MiniHeaderIllustration />
            <HelpImg src="/help/report-sheets/groups.png" caption="مجموعة أعمدة في المحرّر" />
          </HelpStep>

          <HelpStep n={4} title="الترتيب">
            <p>كل عمود ومجموعة عليهم سهمين <ArrowUpDown size={11} className="inline text-gray-400" /> لأعلى/أسفل — الترتيب ده هو ترتيب الأعمدة في الجدول والإكسل (من اليمين للشمال).</p>
          </HelpStep>

          <HelpStep n={5} title="علامة «أساسي»">
            <p>الأعمدة اللي عليها شارة <span className="text-[9px] font-bold text-brand-500 bg-brand-50 rounded px-1 py-0.5">أساسي</span> جاية من القالب الرسمي للتقرير (م / الساعة / اليوم / المنطقة / الوصف / المسئولية / الصور / الموقف / ملاحظات...).</p>
            <p>تقدر تعيد تسميتها أو تلوّنها أو ترتّبها أو تشيلها — بس بحذر، لأنها <b>بتظهر في تصدير الإكسل الرسمي</b>.</p>
            <MiniFieldRow color="#FF0000" label="الساعة" type="وقت" sys />
          </HelpStep>

          <HelpStep n={6} title="المعاينة">
            <p>جدول <b>«معاينة الجدول»</b> فوق المحرّر بيوريك الشكل النهائي زي الإكسل بالظبط، وبيتحدّث مع كل تعديل. لو عايز تشوف المحرّر كامل:</p>
            <HelpImg src="/help/report-sheets/sheet-editor.png" caption="محرّر الشيت + المعاينة + قائمة الأعمدة" />
          </HelpStep>
        </div>

        <div className="px-5 py-3 shrink-0 border-t border-gray-100">
          <button onClick={onClose} className="w-full bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl">تمام، فهمت</button>
        </div>
      </div>
    </div>
  );
}
