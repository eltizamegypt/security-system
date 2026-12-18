"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X,Delete,ShieldCheck } from "lucide-react";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import type { SiteOperator } from "@/lib/utils/siteOperators";

export default function OperatorPicker({
  operators,
  onChoose,
  onClose,
  bypassPin = false,
}: {
  operators: SiteOperator[];
  onChoose: (operatorId: string, pin: string) => Promise<boolean>;
  onClose?: () => void;
  bypassPin?: boolean;
}) {
  const [picked, setPicked] = useState<SiteOperator | null>(null);
  const [pin, setPin] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  async function submitPin(fullPin: string) {
    if (!picked || checking) return;
    setChecking(true);
    setError("");
    const ok = await onChoose(picked.id, fullPin);
    setChecking(false);
    if (!ok) {
      setError("الرقم السري غلط");
      setPin("");
    }
  }

  function tapDigit(d: string) {
    if (pin.length >= 4 || checking) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) submitPin(next);
  }

  const body = (
    <div dir="rtl" className="fixed inset-0 z-[80] bg-brand-900 flex flex-col">
      <div className="flex items-center justify-between px-5 pt-6 pb-4">
        <div className="flex items-center gap-2">
          <BrandDiamonds size={8} />
          <span className="text-white font-bold text-sm">مين انت؟</span>
        </div>
        {onClose && (
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
            <X size={16} className="text-white" />
          </button>
        )}
      </div>

      {(!picked || bypassPin) ? (
        <div className="flex-1 overflow-y-auto px-5 pb-8">
          <p className="text-white/50 text-xs mb-4">
            {bypassPin ? "بتشوف كمطور — اختر فرد للمعاينة (بدون رقم سري)" : "اختر اسمك من القايمة"}
          </p>
          {operators.length === 0 ? (
            <p className="text-white/60 text-sm text-center py-16">
              مفيش أفراد مسجّلين لهذا الموقع — تواصل مع الإدارة
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {operators.map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    if (bypassPin) { onChoose(o.id, ""); return; }
                    setPicked(o); setPin(""); setError("");
                  }}
                  className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 text-right active:scale-[0.97] transition-transform"
                >
                  <p className="text-white font-bold text-[15px] leading-tight">{o.full_name}</p>
                  <p className={`text-[11px] mt-1 ${o.role === "manager" ? "text-brand-lime" : "text-brand-sky-dark"}`}>
                    {o.role === "manager" ? "مدير تشغيل" : "مشرف"}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center px-8">
          <p className="text-white/50 text-xs mb-1">الرقم السري لـ</p>
          <p className="text-white font-bold text-lg mb-6">{picked.full_name}</p>

          <div className="flex gap-3 mb-3">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`w-3.5 h-3.5 rounded-full border-2 ${
                  i < pin.length ? "bg-brand-lime border-brand-lime" : "border-white/30"
                }`}
              />
            ))}
          </div>
          <div className="h-5 mb-4">
            {checking ? (
              <span className="text-white/50 text-xs flex items-center gap-1"><ShieldCheck size={12} /> جارٍ التحقق…</span>
            ) : error ? (
              <span className="text-red-300 text-xs">{error}</span>
            ) : null}
          </div>

          <div dir="ltr" className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                onClick={() => tapDigit(d)}
                className="h-14 rounded-xl bg-white/[0.08] text-white text-xl font-bold active:bg-white/20"
              >
                {d}
              </button>
            ))}
            <button
              onClick={() => { setPicked(null); setPin(""); setError(""); }}
              className="h-14 rounded-xl text-white/50 text-[11px] active:bg-white/10"
            >
              رجوع
            </button>
            <button
              onClick={() => tapDigit("0")}
              className="h-14 rounded-xl bg-white/[0.08] text-white text-xl font-bold active:bg-white/20"
            >
              0
            </button>
            <button
              onClick={() => !checking && setPin((p) => p.slice(0, -1))}
              className="h-14 rounded-xl text-white/60 flex items-center justify-center active:bg-white/10"
            >
              <Delete size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(body, document.body);
}
