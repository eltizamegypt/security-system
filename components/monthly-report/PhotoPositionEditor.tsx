"use client";

import { useRef,useState } from "react";
import { X,RotateCcw } from "lucide-react";
import { parsePhotoUrl,stripPhotoPosition,withPhotoPosition } from "@/lib/utils/monthlyReportData";

export default function PhotoPositionEditor({
  url,
  onSave,
  onClose,
}: {
  url: string;
  onSave: (newUrl: string) => void;
  onClose: () => void;
}) {
  const initial = parsePhotoUrl(url);
  const cleanUrl = stripPhotoPosition(url);
  const [pos, setPos] = useState({ x: initial.x, y: initial.y });
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ x: number; y: number } | null>(null);

  function handlePointerDown(e: React.PointerEvent) {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragging.current = { x: e.clientX, y: e.clientY };
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragging.current || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const dxPct = ((e.clientX - dragging.current.x) / rect.width) * 100;
    const dyPct = ((e.clientY - dragging.current.y) / rect.height) * 100;
    dragging.current = { x: e.clientX, y: e.clientY };
    setPos((p) => ({
      x: Math.min(100, Math.max(0, p.x - dxPct)),
      y: Math.min(100, Math.max(0, p.y - dyPct)),
    }));
  }

  function handlePointerUp() {
    dragging.current = null;
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4" dir="rtl">
      <div className="bg-white w-full max-w-sm rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-bold text-brand-900">اسحب الصورة لضبط الزاوية</p>
          <button onClick={onClose} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
        </div>

        <div
          ref={boxRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full rounded-xl overflow-hidden touch-none cursor-grab active:cursor-grabbing border border-gray-200"
          style={{
            aspectRatio: "4 / 3",
            backgroundImage: `url(${cleanUrl})`,
            backgroundSize: "cover",
            backgroundPosition: `${pos.x}% ${pos.y}%`,
          }}
        />
        <p className="text-[11px] text-gray-400 mt-2 text-center">حجم ونسبة الخانة الفعلية في الشريحة بيختلفوا حسب عدد الصور — ده تقريب لضبط الاتجاه العام.</p>

        <div className="flex gap-2 mt-4">
          <button
            onClick={() => setPos({ x: 50, y: 35 })}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-bold"
          >
            <RotateCcw size={14} /> إعادة تعيين
          </button>
          <button
            onClick={() => onSave(withPhotoPosition(cleanUrl, pos.x, pos.y))}
            className="flex-1 bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl"
          >
            حفظ
          </button>
        </div>
      </div>
    </div>
  );
}
