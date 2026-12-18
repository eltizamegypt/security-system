"use client";

import { useState,useRef } from "react";
import { Pencil,Trash2,Tag,MapPin,Clock,CheckCircle2,PauseCircle,ListChecks,Award } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { EntryStatus } from "@/lib/utils/dailyEvents";

export type ReclassifyOption = { id: string; code: string; name_ar: string; icon: LucideIcon };
export type PlaceOption = { id: string; name: string };

export default function EventHistoryCard({
  photoUrls,
  categoryLabel,
  caption,
  timeLabel,
  unread = false,
  statusBadge,
  reporterName,
  reclassifyOptions,
  currentCategoryCode,
  onReclassify,
  onEdit,
  onDelete,
  onDetails,
  placeOptions,
  placeLabel,
  onPlaceSelect,
  entryStatus,
  onStatusChange,
  footer,
  onPhotoClick,
  photoOverlay,
  badgeActions,
  onBadgeClick,
  variant = "default",
  isAchievement = false,
  onToggleAchievement,
}: {
  photoUrls: string[];
  categoryLabel: string;
  caption: string;
  timeLabel: string;
  unread?: boolean;
  statusBadge?: { label: string; tone: "success" | "warning" };
  reporterName?: string;
  reclassifyOptions?: ReclassifyOption[];
  currentCategoryCode?: string;
  onReclassify?: (option: ReclassifyOption) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onDetails?: () => void;
  placeOptions?: PlaceOption[];
  placeLabel?: string | null;
  onPlaceSelect?: (pointId: string | null, freeText: string | null) => void;
  entryStatus?: EntryStatus | null;
  onStatusChange?: (status: EntryStatus) => void;
  footer?: React.ReactNode;
  onPhotoClick?: (index: number) => void;
  photoOverlay?: React.ReactNode;
  badgeActions?: React.ReactNode;
  onBadgeClick?: () => void;
  variant?: "default" | "incident";
  isAchievement?: boolean;
  onToggleAchievement?: () => void;
}) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [placeFreeText, setPlaceFreeText] = useState("");
  const [statusOpen, setStatusOpen] = useState(false);
  const hasPhotos = photoUrls.length > 0;
  const hasTools = !!(reclassifyOptions?.length || onEdit || onDelete || onDetails || onPlaceSelect || onStatusChange || onToggleAchievement);

  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollEndTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loopedPhotos = photoUrls.length > 1 ? [...photoUrls, photoUrls[0]] : photoUrls;

  function handleScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    if (el.clientWidth === 0) return;
    const rawIndex = Math.round(el.scrollLeft / el.clientWidth);
    setPhotoIndex(rawIndex % photoUrls.length);

    if (photoUrls.length <= 1) return;
    if (scrollEndTimer.current) clearTimeout(scrollEndTimer.current);
    scrollEndTimer.current = setTimeout(() => {
      if (rawIndex === photoUrls.length && scrollRef.current) {
        scrollRef.current.scrollTo({ left: 0, behavior: "instant" as ScrollBehavior });
      }
    }, 120);
  }

  const badge =
    statusBadge && (
      onBadgeClick ? (
        <button
          onClick={onBadgeClick}
          className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 underline decoration-dotted underline-offset-2 ${
            statusBadge.tone === "success" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
          }`}
        >
          {statusBadge.label}
        </button>
      ) : (
      <span
        className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
          statusBadge.tone === "success" ? "bg-emerald-50 text-emerald-600" : "bg-amber-50 text-amber-600"
        }`}
      >
        {statusBadge.label}
      </span>
      )
    );

  const captionLine = <p className="text-[14.5px] font-bold text-gray-900 leading-relaxed">{caption}</p>;

  const isIncident = variant === "incident";
  const isClassified = isIncident || (!!currentCategoryCode && currentCategoryCode !== "general");
  const gradientStyle = isIncident
    ? { background: "linear-gradient(to left, #f87171, #fb923c)" }
    : { background: "linear-gradient(to left, #7EC6EE, #CEDA51)" };
  const cardWrapClass = isIncident
    ? "bg-white rounded-2xl border-2 border-red-300 ring-2 ring-red-100 shadow-sm"
    : "bg-white rounded-2xl border border-gray-100 shadow-sm";
  const infoLine = (
    <div className="flex items-start justify-between mt-1.5 gap-2">
      <div className="flex items-center gap-1.5 flex-wrap pt-[1px]">
        <span
          className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full ${
            isClassified ? "text-brand-900 font-medium" : "text-gray-500"
          }`}
          style={isClassified ? gradientStyle : undefined}
        >
          <Tag size={11} className={isClassified ? "shrink-0" : "text-gray-400 shrink-0"} />
          {categoryLabel}
        </span>
        {placeLabel && (
          <span
            className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full text-brand-900 font-medium"
            style={gradientStyle}
          >
            <MapPin size={11} className="shrink-0" />
            {placeLabel}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        {badge}
        {badgeActions}
      </div>
    </div>
  );

  const metaLine = (reporterName || timeLabel) && (
    <div className="flex items-center gap-1 mt-1.5 text-[10px] text-gray-400">
      {reporterName && <span>بواسطة {reporterName}</span>}
      {reporterName && timeLabel && <span>·</span>}
      {timeLabel && (
        <span className="flex items-center gap-1">
          <Clock size={11} className="text-gray-400 shrink-0" />
          {timeLabel}
        </span>
      )}
    </div>
  );

  const toolsRow = hasTools && (
    <div className="mt-1.5">
      {unlocked && reclassifyOptions && reclassifyOptions.length > 0 && (
        <div className="flex items-center gap-1.5 mb-2 overflow-x-auto pb-0.5">
          {reclassifyOptions.map((opt) => {
            const active = opt.code === currentCategoryCode;
            const OptIcon = opt.icon;
            return (
              <button
                key={opt.id}
                onClick={() => { onReclassify?.(opt); setUnlocked(false); }}
                className={`flex items-center gap-1 text-[10px] whitespace-nowrap px-2.5 py-1 rounded-full shrink-0 ${
                  active ? "bg-brand-900 text-white shadow-sm" : "text-brand-900 shadow-sm"
                }`}
                style={active ? undefined : gradientStyle}
              >
                <OptIcon size={11} />
                {opt.name_ar}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-col gap-2 relative pt-1.5 border-t border-gray-50">
        <div className="flex items-center flex-wrap justify-between gap-1.5">
          {reclassifyOptions && reclassifyOptions.length > 0 && (
            <button
              onClick={() => setUnlocked((v) => !v)}
              className={`flex items-center gap-1 h-[30px] px-2.5 rounded-full border transition-colors ${unlocked ? "bg-brand-900 border-brand-900 text-white" : "border-gray-200 text-gray-600"}`}
            >
              <Tag size={13} />
              <span className="text-[10.5px] font-medium">تصنيف</span>
            </button>
          )}
          {onPlaceSelect && (
            <div className="relative">
              <button
                onClick={() => setPlaceOpen((v) => !v)}
                className={`flex items-center gap-1 h-[30px] px-2.5 rounded-full border transition-colors ${placeOpen ? "bg-brand-900 border-brand-900 text-white" : "border-gray-200 text-gray-600"}`}
              >
                <MapPin size={13} />
                <span className="text-[10.5px] font-medium">مكان</span>
              </button>
              {placeOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setPlaceOpen(false)} />
                  <div className="absolute right-0 bottom-[38px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-2.5 w-56 max-h-64 overflow-y-auto">
                    {(placeOptions ?? []).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => { onPlaceSelect(p.id, null); setPlaceOpen(false); }}
                        className="w-full text-right px-2.5 py-1.5 text-[12px] text-gray-600 hover:bg-gray-50 rounded-lg"
                      >
                        {p.name}
                      </button>
                    ))}
                    <div className="border-t border-gray-100 mt-1.5 pt-1.5 flex gap-1.5">
                      <input
                        value={placeFreeText}
                        onChange={(e) => setPlaceFreeText(e.target.value)}
                        placeholder="مكان آخر..."
                        className="flex-1 min-w-0 text-[12px] border border-gray-200 rounded-lg px-2 py-1.5"
                      />
                      <button
                        onClick={() => { if (placeFreeText.trim()) { onPlaceSelect(null, placeFreeText.trim()); setPlaceFreeText(""); setPlaceOpen(false); } }}
                        className="text-[11px] bg-brand-900 text-white px-2.5 rounded-lg"
                      >
                        حفظ
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
          {onStatusChange && (
            <div className="relative">
              <button
                onClick={() => setStatusOpen((v) => !v)}
                className={`flex items-center gap-1 h-[30px] px-2.5 rounded-full border transition-colors ${
                  statusOpen
                    ? "bg-brand-900 border-brand-900 text-white"
                    : entryStatus === "HOLD"
                      ? "border-amber-200 text-amber-600 bg-amber-50"
                      : "border-emerald-200 text-emerald-600 bg-emerald-50"
                }`}
              >
                {entryStatus === "HOLD" ? <PauseCircle size={13} /> : <CheckCircle2 size={13} />}
                <span className="text-[10.5px] font-medium">{entryStatus === "HOLD" ? "HOLD" : "DONE"}</span>
              </button>
              {statusOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setStatusOpen(false)} />
                  <div className="absolute right-0 bottom-[38px] z-20 bg-white rounded-xl shadow-lg border border-gray-100 p-1.5 w-28">
                    <button
                      onClick={() => { onStatusChange("DONE"); setStatusOpen(false); }}
                      className={`w-full text-right px-2.5 py-1.5 text-[12px] rounded-lg ${entryStatus !== "HOLD" ? "bg-emerald-50 text-emerald-600 font-medium" : "text-gray-600 hover:bg-gray-50"}`}
                    >
                      DONE
                    </button>
                    <button
                      onClick={() => { onStatusChange("HOLD"); setStatusOpen(false); }}
                      className={`w-full text-right px-2.5 py-1.5 text-[12px] rounded-lg ${entryStatus === "HOLD" ? "bg-amber-50 text-amber-600 font-medium" : "text-gray-600 hover:bg-gray-50"}`}
                    >
                      HOLD
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-1.5">
          {onToggleAchievement && (
            <button
              onClick={onToggleAchievement}
              aria-label={isAchievement ? "إلغاء تعليم كإنجاز" : "إضافة للإنجازات"}
              title={isAchievement ? "إلغاء تعليم كإنجاز" : "إضافة للإنجازات"}
              className={`w-[30px] h-[30px] rounded-full border flex items-center justify-center ${
                isAchievement ? "bg-amber-400 border-amber-400 text-white" : "border-gray-200 text-gray-500 hover:bg-gray-50"
              }`}
            >
              <Award size={13} />
            </button>
          )}
          {onDetails && (
            <button onClick={onDetails} aria-label="تفاصيل" className="w-[30px] h-[30px] rounded-full border border-gray-200 text-gray-500 flex items-center justify-center hover:bg-gray-50">
              <ListChecks size={13} />
            </button>
          )}
          {onEdit && (
            <button onClick={onEdit} aria-label="تعديل" className="w-[30px] h-[30px] rounded-full border border-gray-200 text-gray-500 flex items-center justify-center hover:bg-gray-50">
              <Pencil size={13} />
            </button>
          )}
          {onDelete && (
            <button onClick={onDelete} aria-label="حذف" className="w-[30px] h-[30px] rounded-full border border-red-200 text-red-500 flex items-center justify-center hover:bg-red-50">
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (!hasPhotos) {
    return (
      <div className={`${cardWrapClass} px-3 py-3`}>
        {captionLine}
        {infoLine}
        {toolsRow}
        {metaLine}
        {footer}
      </div>
    );
  }

  return (
    <div className={`${cardWrapClass} overflow-hidden`}>
      <div className="relative">
        <div ref={scrollRef} dir="ltr" onScroll={handleScroll} className="flex overflow-x-auto snap-x snap-mandatory">
          {loopedPhotos.map((url, i) => (
            <img
              key={i}
              src={url}
              alt=""
              loading="lazy"
              decoding="async"
              onClick={() => onPhotoClick?.(i % photoUrls.length)}
              className={`w-full aspect-square object-cover shrink-0 snap-center ${onPhotoClick ? "cursor-pointer" : ""}`}
            />
          ))}
        </div>
        {photoUrls.length > 1 && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
            {photoUrls.map((_, i) => (
              <span key={i} className={`w-1.5 h-1.5 rounded-full transition-colors ${i === photoIndex ? "bg-white" : "bg-white/40"}`} />
            ))}
          </div>
        )}
        <span className={`absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full backdrop-blur-sm text-white ${isIncident ? "bg-red-600/90 font-bold" : "bg-black/50"}`}>
          {categoryLabel}
        </span>
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          {unread && <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white/70 shrink-0" />}
          {photoUrls.length > 1 && (
            <span className="text-[10px] bg-black/50 text-white px-2 py-0.5 rounded-full backdrop-blur-sm">
              {photoIndex + 1}/{photoUrls.length}
            </span>
          )}
        </div>
        {photoOverlay && (
          <div className="absolute bottom-2.5 right-2.5">{photoOverlay}</div>
        )}
      </div>
      <div className="px-3 py-2">
        {captionLine}
        {infoLine}
        {toolsRow}
        {metaLine}
        {footer}
      </div>
    </div>
  );
}
