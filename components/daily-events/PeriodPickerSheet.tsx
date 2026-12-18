"use client";

import { useState,useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronRight,ChevronLeft,X } from "lucide-react";

export type PeriodScope = { kind: "all" } | { kind: "month"; year: number; month: number };

const MONTH_NAMES_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

export function periodScopeLabel(scope: PeriodScope): string {
  if (scope.kind === "all") return "الكل";
  const now = new Date();
  if (scope.year === now.getFullYear() && scope.month === now.getMonth() + 1) return "هذا الشهر";
  return MONTH_NAMES_AR[scope.month - 1];
}

export default function PeriodPickerSheet({
  scope,
  onPick,
  onClose,
}: {
  scope: PeriodScope;
  onPick: (scope: PeriodScope) => void;
  onClose: () => void;
}) {
  const now = new Date();
  const [pickYear, setPickYear] = useState(scope.kind === "month" ? scope.year : now.getFullYear());
  const isFuture = (y: number, m: number) => y > now.getFullYear() || (y === now.getFullYear() && m > now.getMonth() + 1);

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h3 className="font-bold text-brand-900 text-sm">الفترة</h3>
          <button onClick={onClose} className="text-gray-400"><X size={18} /></button>
        </div>

        <div className="flex gap-2 px-4 pb-3">
          <button
            onClick={() => onPick({ kind: "all" })}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-colors ${
              scope.kind === "all" ? "bg-[#0E1A2C] text-brand-lime" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
            }`}
          >
            الكل
          </button>
          <button
            onClick={() => onPick({ kind: "month", year: now.getFullYear(), month: now.getMonth() + 1 })}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-colors ${
              scope.kind === "month" && scope.year === now.getFullYear() && scope.month === now.getMonth() + 1
                ? "bg-[#0E1A2C] text-brand-lime"
                : "bg-gray-50 text-gray-700 hover:bg-gray-100"
            }`}
          >
            هذا الشهر
          </button>
        </div>

        <div className="border-t border-gray-100">
          <div className="flex items-center justify-between px-5 py-3">
            <button onClick={() => setPickYear((y) => y - 1)} className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 rounded-lg">
              <ChevronRight size={18} />
            </button>
            <span className="text-xs text-gray-400 font-medium" dir="ltr">{pickYear}</span>
            <button
              onClick={() => setPickYear((y) => y + 1)}
              disabled={pickYear >= now.getFullYear()}
              className="w-8 h-8 flex items-center justify-center text-gray-500 hover:bg-gray-50 rounded-lg disabled:opacity-30"
            >
              <ChevronLeft size={18} />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 px-4 pb-5">
            {MONTH_NAMES_AR.map((name, i) => {
              const m = i + 1;
              const disabled = isFuture(pickYear, m);
              const active = scope.kind === "month" && scope.year === pickYear && scope.month === m;
              return (
                <button
                  key={m}
                  disabled={disabled}
                  onClick={() => onPick({ kind: "month", year: pickYear, month: m })}
                  className={`py-2.5 rounded-xl text-xs font-semibold transition-colors ${
                    active ? "bg-[#0E1A2C] text-brand-lime" : disabled ? "text-gray-300" : "bg-gray-50 text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
