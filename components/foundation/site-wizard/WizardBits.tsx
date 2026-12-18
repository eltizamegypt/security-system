"use client";

import { AlertCircle,Minus,Plus } from "lucide-react";
import type { ReactNode } from "react";

export const INPUT =
  "w-full border border-gray-200 rounded-2xl px-4 py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-brand-lime bg-white";

export function UsageTags({ places }: { places: string[] }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <span className="text-[10px] text-gray-400">يظهر في</span>
      {places.map((p) => <span key={p} className="text-[10px] font-bold text-brand-sky-dark bg-brand-sky-soft rounded-full px-2 py-0.5">{p}</span>)}
    </span>
  );
}

export function Field({ label, hint, warn, required, shownIn, children }: { label: string; hint?: string; warn?: string; required?: boolean; shownIn?: string[]; children: ReactNode }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-1.5">
        <label className="block text-sm font-bold text-brand-900 shrink-0">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {shownIn && shownIn.length > 0 && <UsageTags places={shownIn} />}
      </div>
      {warn && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2 mb-2.5">
          <AlertCircle size={15} className="shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed font-medium">{warn}</p>
        </div>
      )}
      {children}
      {hint && <p className="text-[11px] text-gray-400 mt-1.5">{hint}</p>}
    </div>
  );
}

export function ProgressRing({ done, total, size = 56 }: { done: number; total: number; size?: number }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const pct = total === 0 ? 0 : done / total;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={5} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#CEDA51" strokeWidth={5} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: "stroke-dashoffset 600ms ease" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[13px] font-black text-white">
        {done}/{total}
      </span>
    </div>
  );
}

export function ErrorNote({ text }: { text: string }) {
  if (!text) return null;
  return <p className="text-sm text-red-600 bg-red-50 px-4 py-2.5 rounded-xl">{text}</p>;
}

export function BigButton({
  children, onClick, disabled, variant = "primary", type = "button",
}: { children: ReactNode; onClick?: () => void; disabled?: boolean; variant?: "primary" | "ghost" | "danger"; type?: "button" | "submit" }) {
  const styles = {
    primary: "bg-brand-lime text-brand-900 hover:brightness-95",
    ghost: "bg-white text-brand-900 border-2 border-gray-200 hover:bg-gray-50",
    danger: "bg-white text-red-600 border-2 border-red-100 hover:bg-red-50",
  }[variant];
  return (
    <button
      type={type} onClick={onClick} disabled={disabled}
      className={`w-full py-3.5 rounded-2xl text-[15px] font-black active:scale-[0.98] transition-all disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label="إنقاص"
        className="w-8 h-8 rounded-full bg-brand-50 text-brand-900 flex items-center justify-center active:scale-90"><Minus size={14} strokeWidth={3} /></button>
      <input
        value={value} inputMode="numeric"
        onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); onChange(Number.isNaN(n) ? min : Math.min(max, Math.max(min, n))); }}
        className="w-11 text-center text-[15px] font-black text-brand-900 bg-transparent focus:outline-none"
      />
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label="زيادة"
        className="w-8 h-8 rounded-full bg-brand-lime text-brand-900 flex items-center justify-center active:scale-90"><Plus size={14} strokeWidth={3} /></button>
    </div>
  );
}

export function Section({ title, hint, shownIn, children }: { title: string; hint?: string; shownIn?: string[]; children: ReactNode }) {
  return (
    <section className="rounded-2xl border-2 border-gray-100 p-4 space-y-3">
      <div>
        <h3 className="text-[15px] font-black text-brand-900">{title}</h3>
        {shownIn && shownIn.length > 0 && <div className="mt-1"><UsageTags places={shownIn} /></div>}
        {hint && <p className="text-[11px] text-gray-400 mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  );
}
