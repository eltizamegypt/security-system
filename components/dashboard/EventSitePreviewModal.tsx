"use client";

import { X } from "lucide-react";
import EventHistoryCard from "@/components/daily-events/EventHistoryCard";

export type SiteEventItem = {
  id: string; description: string; photos: string[]; categoryLabel: string; timeLabel: string;
  reporterName?: string; placeLabel?: string | null;
};

export default function EventSitePreviewModal({
  siteName,
  events,
  monthLabel,
  onClose,
  onPhotoClick,
}: {
  siteName: string;
  events: SiteEventItem[];
  monthLabel: string;
  onClose: () => void;
  onPhotoClick: (photos: string[], index: number) => void;
}) {

  return (
    <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center" dir="rtl">
      <button aria-label="إغلاق" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[90vh] flex flex-col bg-brand-900 rounded-t-3xl sm:rounded-3xl border border-white/10 overflow-hidden">
        <div className="shrink-0 flex items-center justify-between px-4 pt-3.5 pb-3 border-b border-white/10">
          <div className="min-w-0">
            <p className="text-[15px] font-extrabold text-white truncate">{siteName}</p>
            <p className="text-[10px] text-white/40">{events.length} {events.length === 1 ? "event" : "events"} · {monthLabel}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center transition-all shrink-0"
          >
            <X size={15} className="text-white" strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {events.length === 0 ? (
            <p className="text-[11px] text-white/40 text-center py-6">لا توجد أحداث</p>
          ) : events.map((ev) => (
            <EventHistoryCard
              key={ev.id}
              photoUrls={ev.photos}
              caption={ev.description}
              categoryLabel={ev.categoryLabel}
              timeLabel={ev.timeLabel}
              reporterName={ev.reporterName}
              placeLabel={ev.placeLabel}
              onPhotoClick={(i) => ev.photos.length > 0 && onPhotoClick(ev.photos, i)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
