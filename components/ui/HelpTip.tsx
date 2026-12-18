"use client";

import { useState } from "react";
import { Lightbulb,X } from "lucide-react";

type HelpItem = {
  label: string;
  desc: string;
  color?: "gray" | "amber" | "emerald" | "blue" | "red";
};

const DOT: Record<NonNullable<HelpItem["color"]>, string> = {
  gray: "bg-gray-300",
  amber: "bg-amber-400",
  emerald: "bg-emerald-500",
  blue: "bg-blue-500",
  red: "bg-red-400",
};

export default function HelpTip({ title, items }: { title: string; items: HelpItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-6 h-6 flex items-center justify-center rounded-full bg-amber-50 text-amber-500 hover:bg-amber-100 transition-colors shrink-0"
        aria-label="إزاي تشتغل الشاشة دي"
      >
        <Lightbulb size={13} />
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl max-h-[85vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white">
              <div className="flex items-center gap-2">
                <Lightbulb size={16} className="text-amber-500" />
                <h3 className="font-bold text-gray-900 text-sm">{title}</h3>
              </div>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-4 space-y-3.5">
              {items.map((it, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${DOT[it.color ?? "gray"]}`} />
                  <div>
                    <p className="text-sm font-bold text-gray-800">{it.label}</p>
                    <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{it.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
