"use client";

import { useState } from "react";
import { Info,X,MapPin } from "lucide-react";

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

function MiniPointCard() {
  return (
    <div className="flex items-center gap-2 bg-white rounded-lg border border-brand-100 px-2.5 py-1.5 my-1">
      <MapPin size={13} className="text-brand-500 shrink-0" />
      <span className="flex-1 text-[11.5px] font-bold text-gray-800 truncate">البوابة الرئيسية</span>
      <span className="text-[9px] bg-indigo-50 text-indigo-600 px-1.5 py-0.5 rounded">بوابة</span>
    </div>
  );
}

function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center p-4" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white rounded-2xl max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0 border-b border-gray-100">
          <h3 className="text-[15px] font-extrabold text-brand-900">نقاط الانتشار — إيه فايدتها</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90"><X size={15} strokeWidth={2.5} /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <p className="text-[12px] text-gray-600 leading-relaxed bg-brand-50/60 rounded-xl px-3 py-2.5">
            <b>نقطة الانتشار</b> = مكان فعلي جوّه موقعك (بوابة، مبنى، كاميرا، نقطة حراسة...). لما تسجّلها هنا مرة واحدة، تبقى متاحة كـ<b>قايمة اختيار جاهزة</b> بدل ما أي حد يكتب مكان الحادث نص حر كل مرة.
          </p>

          <HelpStep n={1} title="تضيف نقطة">
            <p>زرار <b>«+ إضافة نقطة»</b> — الاسم بس إجباري (زي «البوابة الرئيسية»)، والباقي اختياري:</p>
            <p>• <b>النوع</b> — بوابة/مبنى/كاميرا... لتصنيفها بصريًا.</p>
            <p>• <b>كود المسح (QR/NFC)</b> — لو هتستخدمها لاحقًا في تتبّع الدوريات.</p>
            <p>• <b>الإحداثيات</b> — موقعها على الخريطة لو متاح.</p>
            <MiniPointCard />
          </HelpStep>

          <HelpStep n={2} title="مين بيستخدمها — تسجيل الحوادث">
            <p>لما مدير الموقع يسجّل حادثة، حقل <b>«مكان الحادث»</b> بيديله يختار من نقاط موقعه دي مباشرة (أو يكتب حر لو مش لاقي المكان في القايمة).</p>
          </HelpStep>

          <HelpStep n={3} title="فين بتبان الفايدة">
            <p>• شاشة حوادث <b>الإدارة العليا</b> بتوري اسم النقطة الصحيح بدل مكان فاضي أو نص غير موحّد.</p>
            <p>• <b>تصدير التقرير الشهري (إكسل)</b> — أي حدث محدد له نقطة بيطلع اسمها صح في الملف، بدل عمود فاضي.</p>
          </HelpStep>

          <HelpStep n={4} title="الأرشفة">
            <p>زرار <b>«أرشفة»</b> بيوقف النقطة من الظهور في قايمة الاختيار الجديدة — النقطة نفسها والحوادث القديمة المرتبطة بيها بتفضل زي ما هي. تقدر تسترجعها في أي وقت.</p>
          </HelpStep>
        </div>

        <div className="px-5 py-3 shrink-0 border-t border-gray-100">
          <button onClick={onClose} className="w-full bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl">تمام، فهمت</button>
        </div>
      </div>
    </div>
  );
}
