"use client";

import { useState,useRef,useEffect } from "react";
import { Download } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons/BrandIcons";
import type { OrgTree } from "./CompanyOrgDrawer";
import OrgTreeVisual from "./OrgTreeVisual";

interface Props {
  tree: OrgTree;
  onClose: () => void;
}

export default function OrgTreeShareModal({ tree, onClose }: Props) {
  const [saving, setSaving] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [copiedFallback, setCopiedFallback] = useState(false);
  const [captureError, setCaptureError] = useState("");
  const [readyFile, setReadyFile] = useState<File | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  async function captureCardImage(): Promise<Blob | null> {
    if (!cardRef.current) return null;
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(cardRef.current, { backgroundColor: null, scale: 2, useCORS: true });
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png", 1));
  }

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const blob = await captureCardImage();
        if (!cancelled && blob) {
          setReadyFile(new File([blob], `org-structure-${Date.now()}.png`, { type: "image/png" }));
        }
      } catch {  }
    }, 450);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleShare() {
    setCaptureError("");

    if (readyFile && navigator.canShare && navigator.canShare({ files: [readyFile] })) {
      try {
        await navigator.share({ files: [readyFile], title: "Eltizam Egypt Org. Security Structure" });
        return;
      } catch (shareErr) {
        if (shareErr instanceof Error && shareErr.name === "AbortError") return;
      }
    }

    setCapturing(true);
    try {
      const blob = readyFile ?? await captureCardImage();
      if (!blob) throw new Error("تعذر إنشاء الصورة");
      const file = new File([blob], `org-structure-${Date.now()}.png`, { type: "image/png" });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Eltizam Egypt Org. Security Structure" });
          setCapturing(false);
          return;
        } catch (shareErr) {
          if (shareErr instanceof Error && shareErr.name === "AbortError") {
            setCapturing(false);
            return;
          }
        }
      }

      if (navigator.clipboard && "write" in navigator.clipboard) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopiedFallback(true);
        setTimeout(() => setCopiedFallback(false), 5000);
      } else {
        setCaptureError('المتصفح ده مش بيدعم أي طريقة مشاركة تلقائية — استخدم زر "حفظ على الجهاز" تحت.');
      }
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : "تعذر إنشاء الصورة");
    }
    setCapturing(false);
  }

  async function handleSaveToDevice() {
    setCaptureError("");
    setSaving(true);
    try {
      const blob = await captureCardImage();
      if (!blob) throw new Error("تعذر إنشاء الصورة");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `org-structure-${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      setCaptureError(err instanceof Error ? err.message : "تعذر حفظ الصورة");
    }
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-start overflow-y-auto" style={{ background: "#0a0a0a" }}>
      <div className="w-full max-w-md flex items-center justify-between px-4 py-3 sticky top-0 z-10"
        style={{ background: "#0a0a0a", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
        <span className="text-white text-xs font-medium opacity-70">Eltizam Egypt Org. Security Structure</span>
        <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10">✕</button>
      </div>

      {captureError && <p className="text-red-300 text-[11px] text-center mt-3 px-4">{captureError}</p>}

      {copiedFallback && (
        <p className="text-emerald-300 text-[11px] text-center mt-3 px-4 font-medium">
          ✓ اتنسخت الصورة — افتح واتساب دلوقتي والصقها (Paste) في المحادثة
        </p>
      )}

      <div style={{ padding: "32px 16px 140px", width: "100%", maxWidth: 380 }}>
        <OrgTreeVisual ref={cardRef} tree={tree} />
      </div>

      <div className="fixed bottom-0 inset-x-0 flex justify-center z-20"
        style={{ background: "linear-gradient(180deg, transparent, #0a0a0a 30%)", paddingTop: 24 }}>
        <div className="w-full max-w-md flex items-center justify-center gap-3 px-4 pt-2" style={{ paddingBottom: "calc(1.5rem + env(safe-area-inset-bottom))" }}>
          <button onClick={handleSaveToDevice} disabled={saving}
            aria-label="حفظ على الجهاز"
            className="w-12 h-12 rounded-full border border-white/15 bg-white/5 flex items-center justify-center active:scale-90 transition-transform disabled:opacity-50">
            <Download size={20} className="text-white/80" />
          </button>
          <button onClick={handleShare} disabled={capturing || !readyFile}
            aria-label="إرسال كصورة واتساب"
            className="w-12 h-12 rounded-full flex items-center justify-center active:scale-90 transition-transform disabled:opacity-60"
            style={{ background: "#25D366" }}>
            <WhatsAppIcon size={22} color="#fff" />
          </button>
        </div>
      </div>
    </div>
  );
}
