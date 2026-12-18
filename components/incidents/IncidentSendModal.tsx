"use client";

import { useState,useRef,useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import IncidentReportVisual,{ IncidentReportData } from "./IncidentReportVisual";

export default function IncidentSendModal({
  data,
  onClose,
}: {
  data: IncidentReportData;
  toEmail?: string;
  ccEmails?: string[];
  onClose: () => void;
  onSent?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMounted(true); }, []);

  return (
    <>
      <style>{`
        @media print {
          body > *:not(#incident-print-portal) { display: none !important; }
          #incident-print-portal {
            display: block !important;
            position: static !important;
          }
          #incident-print-portal, #incident-print-portal * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
        }
        @media screen {
          #incident-print-portal { display: none; }
        }
      `}</style>

      <div className="fixed inset-0 bg-black/50 z-50 sm:flex sm:items-center sm:justify-center">
        <div dir="rtl" className="fixed inset-0 sm:relative sm:inset-auto bg-white w-full h-full sm:h-auto sm:rounded-2xl sm:w-[95vw] sm:max-w-2xl sm:max-h-[92vh] flex flex-col overflow-hidden">
          <div className="flex items-center justify-between p-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <img src="/eltizam-logo.png" alt="" className="h-6" />
              <span className="text-sm font-bold">معاينة تقرير الحادث</span>
            </div>
            <button onClick={onClose} className="text-gray-400"><X size={20} /></button>
          </div>

          <div className="overflow-auto flex-1 p-2">
            <IncidentReportVisual ref={cardRef} data={data} />
          </div>
        </div>
      </div>

      {mounted && createPortal(
        <div id="incident-print-portal">
          <IncidentReportVisual data={data} />
        </div>,
        document.body
      )}
    </>
  );
}
