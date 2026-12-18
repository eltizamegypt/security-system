"use client";

import { useEffect,useMemo,useState } from "react";
import { X,Check,Loader2,ImageOff } from "lucide-react";
import type { createClient } from "@/lib/supabase/client";
import { fetchMonthEventPhotos,type EventPhoto } from "@/lib/utils/monthlyReportData";

type Supabase = ReturnType<typeof createClient>;

export default function EventPhotoPicker({
  supabase, siteId, year, month, max, exclude, onPick, onClose,
}: {
  supabase: Supabase;
  siteId: string;
  year: number;
  month: number;
  max: number;
  exclude: string[];
  onPick: (urls: string[]) => void;
  onClose: () => void;
}) {
  const [photos, setPhotos] = useState<EventPhoto[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    fetchMonthEventPhotos(supabase, siteId, year, month).then((p) => { if (alive) setPhotos(p); }).catch(() => { if (alive) setPhotos([]); });
    return () => { alive = false; };
  }, [supabase, siteId, year, month]);

  const available = useMemo(() => (photos ?? []).filter((p) => !exclude.includes(p.url)), [photos, exclude]);

  function toggle(url: string) {
    setSelected((cur) => (cur.includes(url) ? cur.filter((u) => u !== url) : cur.length >= max ? cur : [...cur, url]));
  }

  const dayLabel = (d: string) => (d ? `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}` : "");

  return (
    <div dir="rtl" className="fixed inset-0 z-[90] flex flex-col justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative bg-gray-50 rounded-t-3xl max-h-[90vh] flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center pt-2.5"><span className="w-10 h-1 rounded-full bg-gray-300" /></div>
        <div className="flex items-center justify-between px-5 pt-3 pb-2 shrink-0">
          <div>
            <h3 className="text-[16px] font-bold text-brand-900">صور الأحداث اليومية</h3>
            <p className="text-[11px] text-gray-400 mt-0.5">{max === 1 ? "اختر صورة" : `اختر حتى ${max} ${max === 2 ? "صورتين" : "صور"}`}</p>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-10 h-10 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 transition-all flex items-center justify-center">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 pb-4">
          {photos === null ? (
            <div className="flex items-center justify-center gap-2 py-14 text-gray-400 text-[13px]"><Loader2 size={16} className="animate-spin" /> جارٍ تحميل الصور…</div>
          ) : available.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-14 text-gray-400">
              <ImageOff size={26} strokeWidth={1.5} />
              <p className="text-[13px]">لا توجد صور في أحداث هذا الشهر.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {available.map((p) => {
                const on = selected.includes(p.url);
                const idx = selected.indexOf(p.url);
                return (
                  <button key={p.url} onClick={() => toggle(p.url)} className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all active:scale-[0.97] ${on ? "border-brand-lime" : "border-transparent"}`}>
                    <img src={p.url} alt="" loading="lazy" className="w-full h-full object-cover" />
                    <span className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-right">
                      <span className="block text-[10px] font-medium text-white leading-tight">{dayLabel(p.date)}{p.category ? ` · ${p.category}` : ""}</span>
                      {p.text && <span className="block text-[9px] text-white/80 leading-tight truncate">{p.text}</span>}
                    </span>
                    {on && (
                      <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-brand-lime text-brand-900 text-[11px] font-bold flex items-center justify-center shadow">
                        {max === 1 ? <Check size={14} strokeWidth={3} /> : idx + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="shrink-0 px-5 pb-6 pt-2">
          <button
            onClick={() => onPick(selected)}
            disabled={selected.length === 0}
            className="w-full h-12 rounded-full bg-brand-900 text-white text-[14px] font-medium disabled:opacity-30 active:scale-[0.98] transition-transform"
          >
            {selected.length === 0 ? "اختر الصور" : `إضافة (${selected.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
