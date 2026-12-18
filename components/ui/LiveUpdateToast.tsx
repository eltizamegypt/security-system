"use client";

import { useSyncExternalStore } from "react";
import { Check,Wifi } from "lucide-react";
import { getLiveUpdate,subscribeLiveUpdate } from "@/lib/utils/liveUpdateBus";

export default function LiveUpdateToast() {
  const msg = useSyncExternalStore(subscribeLiveUpdate, getLiveUpdate, () => null);
  if (!msg) return null;
  const reconnected = msg.kind === "reconnected";
  return (
    <div
      role="status"
      aria-live="polite"
      dir="rtl"
      className="pointer-events-none fixed inset-x-0 z-[300] flex justify-center px-4"
      style={{ top: "calc(env(safe-area-inset-top, 0px) + 68px)" }}
    >
      <span
        key={msg.id}
        className="live-toast-in flex items-center gap-1.5 rounded-full bg-brand-900/95 border border-white/10 px-3.5 py-1.5 text-[12px] font-bold text-white shadow-lg backdrop-blur"
      >
        {reconnected ? (
          <Wifi size={13} className="text-brand-sky" strokeWidth={2.5} />
        ) : (
          <Check size={13} className="text-brand-lime" strokeWidth={3} />
        )}
        {reconnected ? "رجع الاتصال · تم التحديث" : "تم التحديث"}
      </span>
    </div>
  );
}
