"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { changeOperatorPin } from "@/lib/utils/siteOperators";

export default function ChangePinModal({
  operatorId,
  operatorName,
  onClose,
}: {
  operatorId: string;
  operatorName: string;
  onClose: () => void;
}) {
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const clean = (v: string) => v.replace(/\D/g, "").slice(0, 4);

  async function save() {
    if (oldPin.length !== 4 || newPin.length !== 4) { setError("الأرقام لازم تكون 4 خانات"); return; }
    if (newPin !== confirmPin) { setError("تأكيد الرقم الجديد مش متطابق"); return; }
    setBusy(true);
    setError("");
    const ok = await changeOperatorPin(createClient(), operatorId, oldPin, newPin);
    setBusy(false);
    if (!ok) { setError("الرقم القديم غلط"); setOldPin(""); return; }
    setDone(true);
    setTimeout(onClose, 1200);
  }

  const body = (
    <div dir="rtl" className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-xs rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <div>
            <h3 className="font-semibold text-gray-900 text-sm">تغيير الرقم السري</h3>
            <p className="text-xs text-gray-400 mt-0.5">{operatorName}</p>
          </div>
          <button onClick={onClose} className="text-gray-400"><X size={18} /></button>
        </div>

        {done ? (
          <p className="text-center text-sm text-emerald-600 font-bold py-8">تم تغيير الرقم السري ✓</p>
        ) : (
          <div className="p-5 space-y-3">
            {[
              { label: "الرقم الحالي", v: oldPin, set: setOldPin },
              { label: "الرقم الجديد", v: newPin, set: setNewPin },
              { label: "تأكيد الرقم الجديد", v: confirmPin, set: setConfirmPin },
            ].map((f) => (
              <div key={f.label}>
                <label className="text-[11px] text-gray-500 block mb-1">{f.label}</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={f.v}
                  onChange={(e) => f.set(clean(e.target.value))}
                  className="w-full text-lg tracking-[0.4em] text-center border border-gray-200 rounded-lg px-3 py-2"
                />
              </div>
            ))}
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              onClick={save}
              disabled={busy}
              className="w-full bg-brand-900 text-white text-sm font-bold py-2.5 rounded-lg disabled:opacity-50"
            >
              {busy ? "جارٍ الحفظ…" : "حفظ"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(body, document.body);
}
