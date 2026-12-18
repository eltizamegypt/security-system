"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { Pencil,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { MONTHS_AR,type YM } from "@/lib/utils/monthReview";

const AttendanceEditForm = dynamic(() => import("./AttendanceEditForm"), { ssr: false });

export default function DayEditPicker({ siteId, siteName, month, onSaved }: { siteId: string; siteName: string; month: YM; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<number | null>(null);
  const [shift, setShift] = useState<"day" | "night">("day");
  const [edit, setEdit] = useState<{ attId: string; date: string; shift: "day" | "night" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const days = new Date(month.year, month.month, 0).getDate();

  async function go() {
    if (!day) { setError("اختر اليوم"); return; }
    setBusy(true); setError("");
    const date = `${month.year}-${String(month.month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const supabase = createClient();
    const { data: sh } = await supabase.from("shifts").select("id").eq("code", shift === "day" ? "SHF-DAY" : "SHF-NIGHT").maybeSingle();
    const { data } = await supabase.from("attendance").select("id, status").eq("site_id", siteId).eq("shift_id", sh?.id ?? "").eq("operational_date", date).maybeSingle();
    setBusy(false);
    if (!data) { setError("هذه الوردية غير مسجّلة، وتُسجَّل أولًا من التسجيل بأثر رجعي"); return; }
    if (data.status === "draft") { setError("هذه الوردية مُرجَعة، ويُعاد تسجيلها أولًا"); return; }
    setOpen(false);
    setEdit({ attId: data.id as string, date, shift });
  }

  return (
    <>
      <button type="button" onClick={() => { setError(""); setDay(null); setOpen(true); }} className="h-9 px-4 rounded-xl border border-gray-300 bg-white text-brand-900 text-[12.5px] font-bold inline-flex items-center gap-1.5 active:scale-95"><Pencil size={13} />تعديل يوم</button>
      {open && createPortal(
        <div dir="rtl" className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          <button aria-label="إغلاق" className="absolute inset-0 bg-black/55" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label="تعديل يوم" className="relative w-full max-w-sm rounded-2xl bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <p className="flex-1 text-[14px] font-extrabold text-brand-900 truncate">تعديل يوم — {siteName} · {MONTHS_AR[month.month - 1]}</p>
              <button onClick={() => setOpen(false)} aria-label="إغلاق" className="w-9 h-9 rounded-full bg-red-500 text-white flex items-center justify-center shrink-0"><X size={15} strokeWidth={2.5} /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["day", "night"] as const).map((s) => <button key={s} onClick={() => { setShift(s); setError(""); }} aria-pressed={shift === s} className={`h-10 rounded-xl text-[12.5px] font-bold border ${shift === s ? "bg-brand-900 text-white border-brand-900" : "border-gray-200 text-brand-900"}`}>{s === "day" ? "الوردية النهارية" : "الوردية الليلية"}</button>)}
            </div>
            <div className="grid grid-cols-7 gap-1.5" dir="ltr">
              {Array.from({ length: days }, (_, i) => i + 1).map((d) => <button key={d} onClick={() => { setDay(d); setError(""); }} aria-pressed={day === d} className={`h-10 rounded-lg text-[13px] font-bold ${day === d ? "bg-brand-900 text-white" : "bg-gray-100 text-brand-900"}`}>{d}</button>)}
            </div>
            {error && <p role="alert" className="text-[12px] font-bold text-red-600">{error}</p>}
            <button onClick={go} disabled={busy || !day} className="w-full h-11 rounded-xl bg-brand-900 text-white text-[13px] font-bold disabled:opacity-40">{busy ? "جارٍ الفتح" : "فتح للتعديل"}</button>
          </div>
        </div>,
        document.body
      )}
      {edit && <AttendanceEditForm attId={edit.attId} siteId={siteId} siteName={siteName} date={edit.date} shift={edit.shift} onClose={() => setEdit(null)} onSaved={onSaved} />}
    </>
  );
}
