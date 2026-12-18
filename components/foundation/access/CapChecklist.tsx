"use client";

import { CAPABILITY_CATALOG } from "@/lib/utils/capabilities";

export default function CapChecklist({
  isOn, onToggle, note, busyKey, disabled,
}: {
  isOn: (key: string) => boolean;
  onToggle: (key: string) => void;
  note?: (key: string) => string | null;
  busyKey?: string | null;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-4">
      {CAPABILITY_CATALOG.map((g) => (
        <section key={g.module}>
          <h4 className="text-[11px] font-bold text-gray-500 mb-1.5">{g.label}</h4>
          <div className="rounded-xl border border-gray-100 bg-white divide-y divide-gray-100">
            {g.caps.map((c) => {
              const on = isOn(c.key);
              const tag = note?.(c.key) ?? null;
              return (
                <button
                  key={c.key}
                  type="button"
                  disabled={disabled || busyKey === c.key}
                  onClick={() => onToggle(c.key)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-right disabled:opacity-50"
                >
                  <span
                    role="switch"
                    aria-checked={on}
                    className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${on ? "bg-brand-900" : "bg-gray-200"}`}
                  >
                    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "right-0.5" : "right-[18px]"}`} />
                  </span>
                  <span className="flex-1 text-[13px] text-gray-800 leading-snug">{c.label}</span>
                  {tag && <span className="text-[10px] font-bold text-amber-700 bg-amber-50 rounded px-1.5 py-0.5">{tag}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
