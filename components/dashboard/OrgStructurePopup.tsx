"use client";

import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { RoleNode,SiteBoth } from "@/lib/utils/orgStructure";

const DAY = "#CEDA51";
const NIGHT = "#7EC6EE";

const ROW_H = 54;

function RoleRow({ node, color }: { node: RoleNode | undefined; color: string }) {
  if (!node) {
    return (
      <div style={{ height: ROW_H }} className="flex items-center justify-center">
        <div className="h-full w-px" style={{ backgroundImage: `linear-gradient(${color}55 50%, transparent 50%)`, backgroundSize: "1px 6px" }} />
      </div>
    );
  }
  return (
    <div
      style={{ height: ROW_H, borderColor: `${color}26` }}
      className="flex items-center justify-between gap-2 rounded-2xl border bg-white/[0.045] px-3 backdrop-blur-sm"
    >
      <p dir="auto" className="flex-1 min-w-0 text-[11px] font-bold text-white/85 leading-tight break-words">{node.name}</p>
      <span className="text-[20px] font-black leading-none tabular-nums shrink-0" style={{ color }}>{node.count}</span>
    </div>
  );
}

function Column({
  rows, map, tone,
}: { rows: string[]; map: Record<string, RoleNode>; tone: "day" | "night" }) {
  const color = tone === "day" ? DAY : NIGHT;
  const total = rows.reduce((n, r) => n + (map[r]?.count ?? 0), 0);
  return (
    <div
      className="flex-1 min-w-0 rounded-3xl border p-2.5"
      style={{
        borderColor: `${color}40`,
        background: `radial-gradient(120% 60% at 50% 0%, ${color}24 0%, transparent 70%), rgba(255,255,255,0.025)`,
        boxShadow: `0 10px 30px -18px ${color}66`,
      }}
    >
      <div className="mb-3 px-1 pt-0.5 text-center">
        <p className="text-[12px] font-extrabold text-white leading-tight">
          {tone === "day" ? "الوردية النهارية" : "الوردية الليلية"}
        </p>
        <p className="text-[9.5px] font-bold uppercase tracking-wider mt-1" style={{ color }}>
          {tone === "day" ? "Day shift" : "Night shift"} · {total}
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="text-[10px] text-white/45 text-center py-4">لا يوجد هيكل معتمد</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((name) => (
            <RoleRow key={name} node={map[name]} color={color} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrgStructurePopup({
  siteName, data, onClose,
}: { siteName: string; siteId?: string; data: SiteBoth | null; onClose: () => void }) {

  const rows: string[] = data
    ? Array.from(
        new Map(
          [...data.day, ...data.night].sort((a, b) => a.order - b.order).map((n) => [n.name, n.order])
        ).keys()
      )
    : [];
  const dayMap: Record<string, RoleNode> = {};
  const nightMap: Record<string, RoleNode> = {};
  (data?.day ?? []).forEach((n) => { dayMap[n.name] = n; });
  (data?.night ?? []).forEach((n) => { nightMap[n.name] = n; });

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        dir="rtl"
        className="relative w-full max-w-[380px] max-h-[92vh] overflow-y-auto rounded-3xl border border-white/10 shadow-2xl"
        style={{ background: "radial-gradient(90% 40% at 50% 0%, rgba(126,198,238,0.10) 0%, transparent 70%), #13182B" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <div>
            <p className="text-[15px] font-extrabold text-white leading-tight">{siteName}</p>
            <p className="text-[9.5px] font-bold uppercase tracking-wider text-white/40 mt-0.5">Site structure</p>
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-90 transition-transform">
            <X size={15} />
          </button>
        </div>

        {!data ? (
          <div className="py-12"><p className="text-[11px] text-white/50 text-center">جارٍ التحميل...</p></div>
        ) : (
          <div className="px-3 pb-4">
            <div className="flex justify-center mt-2">
              <div className="rounded-2xl border border-white/15 bg-white/[0.06] px-5 py-2">
                <p className="text-[11.5px] font-extrabold text-white">مدير الموقع</p>
              </div>
            </div>

            <svg viewBox="0 0 300 34" width="100%" height="34" className="block" aria-hidden="true">
              <defs>
                <linearGradient id="orgLineDay" x1="1" y1="0" x2="0" y2="0">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.35)" />
                  <stop offset="100%" stopColor={DAY} />
                </linearGradient>
                <linearGradient id="orgLineNight" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.35)" />
                  <stop offset="100%" stopColor={NIGHT} />
                </linearGradient>
              </defs>
              <path d="M150 0 L150 8 C150 22, 78 14, 78 32" fill="none" stroke="url(#orgLineDay)" strokeWidth="1.5" />
              <path d="M150 8 C150 22, 222 14, 222 32" fill="none" stroke="url(#orgLineNight)" strokeWidth="1.5" />
              <circle cx="78" cy="32" r="2.6" fill={DAY} />
              <circle cx="222" cy="32" r="2.6" fill={NIGHT} />
            </svg>

            <div className="flex gap-2 items-start">
              <Column rows={rows} map={nightMap} tone="night" />
              <Column rows={rows} map={dayMap} tone="day" />
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
