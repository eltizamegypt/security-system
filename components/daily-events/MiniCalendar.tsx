"use client";

import { useState } from "react";
import { ChevronRight,ChevronLeft } from "lucide-react";

function toLocalStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function MiniCalendar({
  value,
  onChange,
  max,
}: {
  value: string;
  onChange: (date: string) => void;
  max: string;
}) {
  const [viewYear, setViewYear] = useState(Number(value.slice(0, 4)));
  const [viewMonth, setViewMonth] = useState(Number(value.slice(5, 7)) - 1);

  const maxDate = new Date(max + "T00:00:00");
  const isAtMaxMonth = viewYear === maxDate.getFullYear() && viewMonth === maxDate.getMonth();

  function shiftMonth(delta: number) {
    let y = viewYear, m = viewMonth + delta;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewYear(y);
    setViewMonth(m);
  }

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const leadingBlanks = firstOfMonth.getDay();
  const weekdayLabels = ["أحد", "اثن", "ثلا", "أرب", "خمي", "جمع", "سبت"];
  const monthLabel = firstOfMonth.toLocaleDateString("ar-EG", { month: "long", year: "numeric" });

  return (
    <div className="w-56" dir="rtl">
      <div className="flex items-center justify-between mb-2 px-1">
        <button onClick={() => shiftMonth(-1)} className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-gray-700"><ChevronRight size={16} /></button>
        <span className="text-[12px] font-bold text-brand-900">{monthLabel}</span>
        <button onClick={() => shiftMonth(1)} disabled={isAtMaxMonth} className="w-6 h-6 flex items-center justify-center text-gray-400 hover:text-gray-700 disabled:opacity-20"><ChevronLeft size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {weekdayLabels.map((w) => (
          <span key={w} className="text-[9px] text-gray-400 text-center">{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: leadingBlanks }).map((_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
          const d = new Date(viewYear, viewMonth, day);
          const dStr = toLocalStr(d);
          const disabled = dStr > max;
          const active = dStr === value;
          return (
            <button
              key={day}
              disabled={disabled}
              onClick={() => onChange(dStr)}
              className={`w-7 h-7 rounded-full text-[11px] flex items-center justify-center ${
                active ? "text-brand-900 font-bold" : disabled ? "text-gray-300" : "text-gray-600 hover:bg-gray-50"
              }`}
              style={active ? { background: "linear-gradient(135deg, #7EC6EE, #CEDA51)" } : undefined}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}
