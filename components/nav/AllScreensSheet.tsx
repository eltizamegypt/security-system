"use client";

import Link from "next/link";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export type MoreItem = { href?: string; label: string; icon: ReactNode; soon?: boolean; section?: string };

export default function AllScreensSheet({
  items,
  open,
  onClose,
}: {
  items: MoreItem[];
  open: boolean;
  onClose: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div
      className={`fixed inset-0 z-[60] transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      dir="rtl"
    >
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`absolute inset-y-0 left-0 w-72 max-w-[82vw] flex flex-col shadow-2xl border-l border-white/10 transition-transform duration-300 ease-out ${open ? "translate-x-0" : "-translate-x-full"}`}
        style={{
          background: "linear-gradient(160deg, rgba(19,24,43,0.75), rgba(19,24,43,0.55))",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          paddingTop: "env(safe-area-inset-top)",
        }}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/10 shrink-0">
          <h3 className="text-[14px] font-bold text-white">جميع الشاشات</h3>
          <button onClick={onClose} aria-label="إغلاق" className="w-7 h-7 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {items.map((m, i) => {
            const prevSection = i > 0 ? items[i - 1].section : undefined;
            const showHeader = m.section && m.section !== prevSection;
            return (
              <div key={m.label}>
                {showHeader && (
                  <p className={`px-3 text-[10px] font-bold text-white/35 uppercase tracking-wide ${i === 0 ? "mb-1.5" : "mt-3 mb-1.5"}`}>
                    {m.section}
                  </p>
                )}
                {m.soon || !m.href ? (
                  <div className="flex items-center gap-3 px-3 py-3 rounded-xl opacity-40 select-none">
                    <span className="text-white/70 shrink-0">{m.icon}</span>
                    <span className="flex-1 text-[13px] font-medium text-white/70">{m.label}</span>
                    <span className="text-[9px] font-bold bg-white/10 text-white/60 px-1.5 py-0.5 rounded-full shrink-0">قريبًا</span>
                  </div>
                ) : (
                  <Link href={m.href} onClick={onClose}
                    className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-white/10 active:bg-white/15 transition-colors">
                    <span className="text-brand-lime shrink-0">{m.icon}</span>
                    <span className="text-[13px] font-semibold text-white">{m.label}</span>
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
