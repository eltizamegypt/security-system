"use client";

import { useState,useRef,useEffect,useCallback } from "react";
import { Eye,X } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/BrandIcons";
import AttendanceCardVisual from "./AttendanceCardVisual";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { useCapability } from "@/lib/utils/useCapabilities";
import { waitForCardLogo } from "@/lib/utils/cardLogo";

export default function AttendanceCardActions({
  data,
  size = 38,
  className = "",
}: {
  data: ExportData;
  size?: number;
  className?: string;
}) {
  const canWhatsapp = useCapability("attendance.card_whatsapp");
  const [preview, setPreview] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hiddenRef = useRef<HTMLDivElement>(null);
  const preBlobRef = useRef<Blob | null>(null);
  const icon = Math.round(size * 0.46);

  const capture = useCallback(async (): Promise<Blob | null> => {
    if (!hiddenRef.current) return null;
    await waitForCardLogo(hiddenRef.current);
    if (!hiddenRef.current) return null;
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(hiddenRef.current, {
      backgroundColor: null,
      scale: 2,
      useCORS: true,
    });
    return new Promise((res) => canvas.toBlob((b) => res(b), "image/png", 1));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const b = await capture();
        if (!cancelled && b) preBlobRef.current = b;
      } catch {  }
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    const id = ric ? ric(run) : window.setTimeout(run, 600);
    return () => {
      cancelled = true;
      if (!ric) clearTimeout(id as number);
    };
  }, [capture]);

  async function shareCard() {
    if (sharing) return;
    setSharing(true);
    try {
      const blob = preBlobRef.current ?? (await capture());
      if (!blob) {
        setToast("تعذّر تجهيز الصورة — جرّب تاني");
        setTimeout(() => setToast(null), 2500);
        return;
      }
      const file = new File([blob], `attendance-${data.code || Date.now()}.png`, { type: "image/png" });

      if (
        typeof navigator.share === "function" &&
        (!navigator.canShare || navigator.canShare({ files: [file] }))
      ) {
        try {
          await navigator.share({ files: [file], title: `تمام ${data.siteName}` });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${data.code || Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } finally {
      setSharing(false);
    }
  }

  return (
    <>
      <div
        aria-hidden
        style={{ position: "fixed", left: -99999, top: 0, width: 380, pointerEvents: "none" }}
      >
        <AttendanceCardVisual ref={hiddenRef} data={data} />
      </div>

      <div className={`flex items-center gap-2 shrink-0 ${className}`}>
        <button
          type="button"
          onClick={() => setPreview(true)}
          aria-label="عرض كارت التمام"
          className="rounded-xl border border-gray-200 bg-white flex items-center justify-center active:scale-90 transition-transform"
          style={{ width: size, height: size }}
        >
          <Eye size={icon} className="text-gray-600" />
        </button>
        {canWhatsapp && (
          <button
            type="button"
            onClick={shareCard}
            disabled={sharing}
            aria-label="إرسال كارت التمام واتساب"
            className="rounded-xl bg-[#25D366] flex items-center justify-center active:scale-90 transition-transform disabled:opacity-60"
            style={{ width: size, height: size }}
          >
            <WhatsAppIcon size={icon} color="#fff" />
          </button>
        )}
      </div>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[80] bg-gray-900 text-white text-xs px-4 py-2 rounded-full shadow-lg">
          {toast}
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-[75] overflow-y-auto flex flex-col items-center"
          style={{ background: "#0a0a0a" }}
          onClick={() => setPreview(false)}
        >
          <div className="w-full max-w-md flex justify-end px-4 py-3 sticky top-0 z-10" style={{ background: "#0a0a0a" }}>
            <button
              onClick={() => setPreview(false)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:bg-white/10"
              aria-label="إغلاق"
            >
              <X size={20} />
            </button>
          </div>
          <div style={{ padding: "8px 16px 48px", width: "100%", maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <AttendanceCardVisual data={data} />
          </div>
        </div>
      )}
    </>
  );
}
