"use client";

import { useState,useRef,useEffect,useCallback } from "react";
import { Camera,Download,Mail,X } from "lucide-react";
import { ExcelIcon,WhatsAppIcon } from "@/components/icons/BrandIcons";
import HelpTip from "@/components/ui/HelpTip";
import { fetchMonthlyGridData } from "@/lib/utils/fetchMonthlyGridData";
import { generateMonthlyAttendanceWorkbook,downloadWorkbook } from "@/lib/utils/monthlyAttendanceExcel";
import { useCapability } from "@/lib/utils/useCapabilities";
import type { ExportData } from "@/lib/utils/attendanceExport";

export default function AttendanceReviewActionsBar({
  data,
  cardRef,
  siteId,
  operationalDate,
  shift,
  isApproved,
  logbookPhotoUrl,
  teamPhotoUrls,
}: {
  data: ExportData;
  cardRef: React.RefObject<HTMLDivElement | null>;
  siteId: string;
  operationalDate: string;
  shift: "day" | "night";
  isApproved: boolean;
  logbookPhotoUrl?: string | null;
  teamPhotoUrls?: string[] | null;
}) {
  const canExportExcel = useCapability("attendance.export_excel");
  const canCardSave = useCapability("attendance.card_save");
  const canCardWhatsapp = useCapability("attendance.card_whatsapp");

  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showPhotos, setShowPhotos] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const preBlobRef = useRef<Blob | null>(null);

  const hasPhotos = !!logbookPhotoUrl || (teamPhotoUrls?.length ?? 0) > 0;

  const capture = useCallback(async (): Promise<Blob | null> => {
    if (!cardRef.current) return null;
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(cardRef.current, { backgroundColor: null, scale: 2, useCORS: true });
    return new Promise((res) => canvas.toBlob((b) => res(b), "image/png", 1));
  }, [cardRef]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      try {
        const b = await capture();
        if (!cancelled && b) preBlobRef.current = b;
      } catch {  }
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const id = ric ? ric(run) : window.setTimeout(run, 600);
    return () => { cancelled = true; if (!ric) clearTimeout(id as number); };
  }, [capture]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }

  function downloadBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${data.code || Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const blob = preBlobRef.current ?? (await capture());
      if (!blob) { showToast("حصلت مشكلة في تجهيز الصورة"); return; }
      downloadBlob(blob);
    } catch {
      showToast("حصلت مشكلة — جرّب تاني");
    } finally {
      setSaving(false);
    }
  }

  async function handleWhatsapp() {
    setSharing(true);
    try {
      const blob = preBlobRef.current ?? (await capture());
      if (!blob) { showToast("حصلت مشكلة في تجهيز الصورة"); return; }
      const file = new File([blob], `attendance-${data.code || Date.now()}.png`, { type: "image/png" });
      if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
          await navigator.share({ files: [file], title: `تمام ${data.siteName}` });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
      }
      downloadBlob(blob);
    } catch {
      showToast("حصلت مشكلة — جرّب تاني");
    } finally {
      setSharing(false);
    }
  }

  async function handleExportExcel() {
    if (!isApproved || exporting) return;
    setExporting(true);
    try {
      const d = new Date(operationalDate);
      const grid = await fetchMonthlyGridData(siteId, d.getFullYear(), d.getMonth() + 1, shift);
      if (grid) {
        const wb = await generateMonthlyAttendanceWorkbook(grid);
        await downloadWorkbook(wb, `${grid.siteName} - Attendance - ${grid.monthLabel} ${grid.year}.xlsx`);
      }
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between gap-1" dir="rtl">
        <button
          type="button"
          onClick={() => hasPhotos && setShowPhotos(true)}
          disabled={!hasPhotos}
          className="flex flex-col items-center gap-0.5 disabled:opacity-30"
        >
          <Camera size={18} className="text-brand-900" />
          <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">صور</span>
        </button>
        {canExportExcel && (
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!isApproved || exporting}
            className="flex flex-col items-center gap-0.5 disabled:opacity-30"
          >
            <ExcelIcon size={18} />
            <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">تنزيل</span>
          </button>
        )}
        <button type="button" className="flex flex-col items-center gap-0.5 opacity-90">
          <Mail size={18} className="text-brand-900" />
          <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">إرسال</span>
        </button>
        {canCardSave && (
          <button type="button" onClick={handleSave} disabled={saving || sharing} className="flex flex-col items-center gap-0.5 disabled:opacity-30">
            <Download size={18} className="text-brand-900" />
            <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">{saving ? "..." : "حفظ"}</span>
          </button>
        )}
        {canCardWhatsapp && (
          <button type="button" onClick={handleWhatsapp} disabled={saving || sharing} className="flex flex-col items-center gap-0.5 disabled:opacity-30">
            <span className="w-4 h-4 rounded-full bg-[#25D366] flex items-center justify-center shrink-0">
              <WhatsAppIcon size={10} color="#fff" />
            </span>
            <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">{sharing ? "..." : "واتساب"}</span>
          </button>
        )}
        <div className="flex flex-col items-center gap-0.5">
          <HelpTip
            title="مراجعة واعتماد التمام — إزاي تشتغل؟"
            items={[
              { label: "بانتظار الاعتماد", desc: "شركة التشغيل بعتت الأرقام، وبتستنى منك اعتماد أو رجوع.", color: "amber" },
              { label: "معتمد", desc: "خلصت المراجعة، والأرقام دخلت رسميًا في التقارير الشهرية.", color: "emerald" },
              { label: "بانتظار تصحيح شركة التشغيل", desc: "دوست ‏\"رجّع لشركة التشغيل\" لأن رقم غلط — السجل واقف عندهم لحد ما يصححوا ويبعتوا تاني.", color: "amber" },
              { label: "✓ اعتماد", desc: "توافق على الأرقام كما هي، وتدخل رسميًا في السجل الشهري.", color: "blue" },
              { label: "↩ رجّع لشركة التشغيل", desc: "تستخدمها لو لقيت رقم غلط، لسه في نفس اليوم — الأرقام بترجع تتصفر وتُعاد من شركة التشغيل من جديد.", color: "gray" },
              { label: "سجل قديم معتمد", desc: "أي تعديل عليه بعد كده محتاج طلب رسمي من الإدارة العليا — مش بيدك مباشرة.", color: "red" },
            ]}
          />
          <span className="text-[9px] font-bold leading-none text-brand-900/80 whitespace-nowrap">تعليمات</span>
        </div>
      </div>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[130] bg-gray-900 text-white text-xs px-4 py-2 rounded-full shadow-lg">
          {toast}
        </div>
      )}

      {showPhotos && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center px-4" style={{ background: "#0a0a0a" }} onClick={() => setShowPhotos(false)}>
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <span className="text-white text-xs opacity-70">
                صور — {new Date(operationalDate + "T00:00:00").toLocaleDateString("ar-EG")} · {shift === "day" ? "الوردية النهارية" : "الوردية الليلية"}
              </span>
              <button onClick={() => setShowPhotos(false)} className="text-white/60 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {logbookPhotoUrl && (
                <a href={logbookPhotoUrl} target="_blank" rel="noreferrer">
                  <div className="aspect-square rounded-xl overflow-hidden bg-white/5">
                    <img src={logbookPhotoUrl} alt="" className="w-full h-full object-cover" />
                  </div>
                  <p className="text-[10px] text-white/50 text-center mt-1">دفتر التمام</p>
                </a>
              )}
              {teamPhotoUrls && teamPhotoUrls.length > 0 && (
                <a href={teamPhotoUrls[0]} target="_blank" rel="noreferrer" className="relative">
                  <div className="aspect-square rounded-xl overflow-hidden bg-white/5">
                    <img src={teamPhotoUrls[0]} alt="" className="w-full h-full object-cover" />
                  </div>
                  <span className="absolute top-1 left-1 bg-blue-600 text-white text-[9px] px-1.5 py-0.5 rounded-full">
                    {teamPhotoUrls.length}/3
                  </span>
                  <p className="text-[10px] text-white/50 text-center mt-1">صورة الأفراد</p>
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
