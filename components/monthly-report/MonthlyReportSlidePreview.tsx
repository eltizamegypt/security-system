"use client";

import { isPara,paraText,pointNumber } from "@/lib/utils/slideItems";
import { useState,useRef,useEffect } from "react";
import { X } from "lucide-react";
import { fitSlide,bulletMetrics,contentColWidth } from "@/lib/utils/slideFit";
import type { LogoSet } from "@/lib/utils/reportLogos";
import { buildReportSlides,parsePhotoUrl,type MonthlyReportSourceData,type ReportBodyBlock as BodyBlock,type ReportSlide as Slide } from "@/lib/utils/monthlyReportData";
import "./monthlyReportFonts.module.css";

const NAVY = "#11192B";
const LIME = "#CDDB51";
const BLUE = "#7FC6EE";
const DIVIDER_BG = "linear-gradient(135deg, #0a0f1a 0%, #11192B 35%, #1a2748 65%, #0a0f1a 100%)";
const HEADER_GRADIENT = `linear-gradient(to left, ${NAVY}, ${BLUE}, ${LIME})`;
const FOOTER_GRADIENT = `linear-gradient(to left, ${LIME}, ${BLUE}, ${NAVY})`;

const ELTIZAM_IMG_W = 1281;
const ELTIZAM_IMG_H = 1280;
const ELTIZAM_BBOX = { x0: 84, y0: 257, x1: 1196, y1: 1023 };
const ELTIZAM_BBOX_W = ELTIZAM_BBOX.x1 - ELTIZAM_BBOX.x0;
const ELTIZAM_BBOX_H = ELTIZAM_BBOX.y1 - ELTIZAM_BBOX.y0;

function PreparedLogo({ set, bg, height, maxWidth, className = "" }: { set: LogoSet; bg: "dark" | "light"; height: number; maxWidth: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={bg === "dark" ? set.dark : set.light}
      alt=""
      className={`object-contain ${set.opaque ? "rounded-sm" : ""} ${className}`}
      style={{ height, maxWidth }}
    />
  );
}

function EltizamLogo({ height, invert }: { height: number; invert?: boolean }) {
  if (invert) {
    return <img src="/eltizam-logo-white.png" alt="Eltizam" style={{ height, width: "auto", display: "block" }} />;
  }
  const s = height / ELTIZAM_BBOX_H;
  return (
    <div style={{ width: ELTIZAM_BBOX_W * s, height, overflow: "hidden", position: "relative" }}>
      <img
        src="/eltizam-logo.png"
        alt="Eltizam"
        style={{
          position: "absolute",
          width: ELTIZAM_IMG_W * s,
          height: ELTIZAM_IMG_H * s,
          left: -ELTIZAM_BBOX.x0 * s,
          top: -ELTIZAM_BBOX.y0 * s,
        }}
      />
    </div>
  );
}

function PhotoTile({ src, mask }: { src: string; mask?: string }) {
  return (
    <div className="relative w-full h-full overflow-hidden" style={{ WebkitMaskImage: mask, maskImage: mask }}>
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover" style={{ filter: "blur(16px) brightness(0.9)", transform: "scale(1.15)", opacity: 0.55 }} />
      <img src={src} alt="" className="relative w-full h-full object-contain" />
    </div>
  );
}

const MOSAIC_MAX = 6;

function Photo({ src, onFail }: { src: string; onFail: (u: string) => void }) {
  const { url, x, y } = parsePhotoUrl(src);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" onError={() => onFail(src)} className="w-full h-full object-cover" style={{ objectPosition: `${x}% ${y}%`, display: "block" }} />;
}

function PhotoMosaic({ photos, onFail }: { photos: string[]; onFail: (u: string) => void }) {
  const shown = photos.slice(0, MOSAIC_MAX);
  const extra = photos.length - shown.length;
  const n = shown.length;
  const cell = (i: number, flex = 1) => (
    <div key={i} className="relative min-h-0 min-w-0 overflow-hidden" style={{ flex }}>
      <Photo src={shown[i]} onFail={onFail} />
      {extra > 0 && i === n - 1 && (
        <div dir="ltr" className="absolute inset-0 flex items-center justify-center font-bold text-white" style={{ background: "rgba(17,25,43,0.55)", fontSize: 30 }}>+{extra}</div>
      )}
    </div>
  );
  const row = (idx: number[], flex = 1) => (
    <div key={idx.join("-")} className="flex min-h-0" style={{ flex, gap: 3 }}>{idx.map((i) => cell(i))}</div>
  );
  let body: React.ReactNode;
  if (n <= 2) body = shown.map((_, i) => cell(i));
  else if (n === 3) body = [cell(0, 1.4), row([1, 2])];
  else if (n === 4) body = [row([0, 1]), row([2, 3])];
  else { const rows: number[][] = []; for (let i = 0; i < n; i += 2) rows.push(i + 1 < n ? [i, i + 1] : [i]); body = rows.map((r) => row(r)); }
  return <div className="w-full h-full flex flex-col" style={{ gap: 3, background: "white" }}>{body}</div>;
}

function PhotoBleedPanel({ photos, width }: { photos: string[]; width: number }) {
  const [bad, setBad] = useState<string[]>([]);
  const ok = photos.filter((p) => !bad.includes(p));
  if (ok.length === 0) return null;
  return (
    <div className="absolute" style={{ left: 0, top: 58, bottom: 42, width, zIndex: 1 }}>
      <PhotoMosaic photos={ok} onFail={(u) => setBad((b) => (b.includes(u) ? b : [...b, u]))} />
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(to left, rgba(17,25,43,0.55), rgba(17,25,43,0) 38%)" }} />
      <div className="absolute pointer-events-none" style={{ top: 0, bottom: 0, right: 0, width: 4, background: `linear-gradient(to bottom, ${LIME}, ${BLUE})` }} />
      <div className="absolute flex items-center pointer-events-none" style={{ right: -13, bottom: 18, gap: 3 }}>
        <span style={{ width: 20, height: 20, background: BLUE, transform: "rotate(45deg)", borderRadius: 3 }} />
        <span style={{ width: 20, height: 20, background: LIME, transform: "rotate(45deg)", borderRadius: 3, marginRight: -4 }} />
      </div>
    </div>
  );
}

export function CoverSlide({ slide, source }: { slide: Slide; source: MonthlyReportSourceData }) {
  const hasPhoto = !!source.siteCoverPhotoUrl;
  const monthText = slide.blocks.find((b): b is { kind: "text"; text: string } => b.kind === "text")?.text ?? "";
  return (
    <div className="relative w-full h-full overflow-hidden" style={{ background: hasPhoto ? undefined : DIVIDER_BG }}>
      {hasPhoto && <img src={source.siteCoverPhotoUrl!} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0" style={{ background: "linear-gradient(115deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0) 82%)" }} />
      <div dir="ltr" className="absolute" style={{ top: "11%", left: "7%", maxWidth: "78%" }}>
        <div className="text-white font-bold" style={{ fontSize: 38, lineHeight: 1.05 }}>Security<br />Monthly Report</div>
        <div className="text-white/80" style={{ fontSize: 15, marginTop: 10 }}>{monthText}</div>
        <div className="border-t border-white/25" style={{ margin: "16px 0", width: 180 }} />
        <div className="text-white" style={{ fontSize: 17 }}>{slide.title} Project</div>
      </div>
      <div dir="ltr" className="absolute flex items-end justify-between" style={{ bottom: "6%", left: "7%", right: "7%" }}>
        <EltizamLogo height={30} invert />
        {source.logos.cover && <PreparedLogo set={source.logos.cover} bg="dark" height={Math.round(46 * (source.logos.coverScale || 1))} maxWidth={Math.round(260 * (source.logos.coverScale || 1))} className="object-right" />}
      </div>
      {source.approval && (
        <div dir="rtl" className="absolute flex items-center gap-2 rounded-full" style={{ top: "6%", right: "5%", background: "rgba(206,218,81,0.95)", color: "#11192B", padding: "8px 16px", fontSize: 14, fontWeight: 700 }}>
          <span style={{ fontSize: 16 }}>✓</span>
          <span>معتمد · {source.approval.byName} · {new Date(source.approval.at).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}</span>
        </div>
      )}
    </div>
  );
}

export function DividerSlide({ slide, source }: { slide: Slide; source: MonthlyReportSourceData }) {
  const words = slide.title.trim().split(/\s+/);
  const firstWord = words[0] ?? "";
  const rest = words.slice(1).join(" ");
  return (
    <div className="relative w-full h-full p-6 overflow-hidden" style={{ background: DIVIDER_BG }}>
      <div
        className="absolute font-bold pointer-events-none select-none"
        style={{ bottom: "-8%", left: "-1%", fontSize: 420, lineHeight: 1, color: "#ffffff", opacity: 0.07 }}
      >
        {slide.pageNo}
      </div>

      <div className="absolute pointer-events-none select-none" style={{ top: "9%", right: "13%", opacity: 0.07 }}>
        <EltizamLogo height={200} invert />
      </div>
      <div className="absolute flex gap-7 pointer-events-none select-none" style={{ top: "44%", right: "12%" }}>
        <div style={{ width: 140, height: 140, borderRadius: 18, background: BLUE, opacity: 0.13, transform: "rotate(45deg)" }} />
        <div style={{ width: 140, height: 140, borderRadius: 18, background: LIME, opacity: 0.13, transform: "rotate(45deg)" }} />
      </div>

      <div className="relative flex items-start justify-between" dir="ltr">
        <EltizamLogo height={38} invert />
        {source.logos.slide ? <PreparedLogo set={source.logos.slide} bg="dark" height={38} maxWidth={190} /> : <div className="text-white font-bold text-base tracking-wider">{source.siteName.toUpperCase()}</div>}
      </div>
      <div dir="rtl" className="absolute text-right" style={{ bottom: "22%", right: "7%", maxWidth: "78%" }}>
        <div className="font-bold" style={{ color: LIME, fontSize: 42, lineHeight: 1.3 }}>
          <div>{firstWord}</div>
          <div>{rest}</div>
        </div>
        <div className="mt-3" style={{ width: 64, height: 4, borderRadius: 2, background: `linear-gradient(to left, ${LIME}, ${BLUE})` }} />
        <div style={{ color: "#c9d2e3", fontSize: 16 }} className="mt-3">تقرير الأمن الشهري - {new Date(source.year, source.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" })}</div>
      </div>
      <div className="absolute font-bold pointer-events-none select-none" style={{ bottom: "6%", left: "7%", fontSize: 32, lineHeight: 1 }} dir="ltr">
        {(slide.pageNo ?? "").split("").map((ch, i, arr) => {
          const shades = ["#7FC6EE", "#B7DFF7", "#E8F5FD"];
          const color = arr.length <= 1 ? shades[0] : shades[Math.min(shades.length - 1, Math.round((i / (arr.length - 1)) * (shades.length - 1)))];
          return <span key={i} style={{ color }}>{ch}</span>;
        })}
      </div>
    </div>
  );
}

export function ThankYouSlide({ source }: { source: MonthlyReportSourceData }) {
  const photo = source.siteClosingPhotoUrl ?? source.siteCoverPhotoUrl;
  const hasPhoto = !!photo;
  return (
    <div className="relative w-full h-full overflow-hidden" style={{ background: hasPhoto ? undefined : DIVIDER_BG }}>
      {hasPhoto && <img src={photo!} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0" style={{ background: "linear-gradient(115deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.35) 62%, rgba(0,0,0,0) 82%)" }} />
      <div className="absolute" style={{ top: 18, left: 22 }}><EltizamLogo height={38} invert /></div>
      <div dir="ltr" className="absolute text-white font-bold" style={{ top: "42%", left: "6%", fontSize: 46 }}>Thank You</div>
    </div>
  );
}

function RoleIcon() {
  return (
    <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke={LIME} strokeWidth="1.2">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />
      <circle cx="12" cy="12" r="9.3" stroke={BLUE} strokeOpacity={0.5} strokeWidth="0.8" />
    </svg>
  );
}

function ShiftIcon({ night }: { night: boolean }) {
  return night ? (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={LIME} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
  ) : (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={LIME} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
  );
}

function ManpowerBlock({ block }: { block: Extract<BodyBlock, { kind: "manpower" }> }) {
  if (block.shifts.length === 0) return <p className="text-gray-400" style={{ fontSize: 17 }}>لا يوجد حتى الآن هذا الشهر</p>;
  const maxRows = Math.max(...block.shifts.map((s) => s.lines.length));
  const d = maxRows <= 4 ? { row: 52, font: 19, head: 56 } : maxRows <= 6 ? { row: 38, font: 16, head: 46 } : { row: 27, font: 13.5, head: 38 };
  return (
    <div dir="rtl" className="flex flex-col" style={{ gap: 14 }}>
      <div className="grid" style={{ gridTemplateColumns: block.shifts.length > 1 ? "1fr 1fr" : "1fr", gap: 12 }}>
        {block.shifts.map((sh) => (
          <div key={sh.code} className="rounded-xl overflow-hidden border" style={{ borderColor: "#e5e7eb", background: "white" }}>
            <div className="flex items-center justify-between px-3.5" style={{ height: d.head, background: NAVY, color: "white" }}>
              <span className="flex items-center gap-2 font-bold" style={{ fontSize: d.font + 1 }}>
                <ShiftIcon night={sh.code === "SHF-NIGHT"} /> {sh.label}
              </span>
              <span className="font-bold" style={{ fontSize: d.font + 6, color: LIME }}>{sh.total}</span>
            </div>
            {sh.lines.map((l, i) => (
              <div key={i} className="flex items-center justify-between px-3.5" style={{ height: d.row, background: i % 2 ? "#fafafa" : "white", fontSize: d.font, color: "#111827" }}>
                <span dir="ltr" className="text-right">{l.role}</span>
                <span className="font-bold rounded-full text-center" style={{ minWidth: 34, padding: "0 10px", background: "#f1f5cf", color: NAVY }}>{l.count}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between rounded-xl px-4" style={{ height: d.head, background: LIME, color: NAVY }}>
        <span className="font-bold" style={{ fontSize: d.font + 2 }}>الإجمالي العام</span>
        <span className="font-bold" style={{ fontSize: d.font + 10 }}>{block.grandTotal}</span>
      </div>
    </div>
  );
}

export function ContentSlide({ slide, source }: { slide: Slide; source: MonthlyReportSourceData }) {
  const monthLabelAr = new Date(source.year, source.month - 1, 1).toLocaleDateString("ar-EG", { month: "long", year: "numeric" });
  const hasPhotos = slide.photos.length > 0;
  const tableBlock = slide.blocks.find((b) => b.kind === "table");
  const rowCount = tableBlock && tableBlock.kind === "table" ? tableBlock.rows.length : 0;
  const rowPhotoBlock = slide.blocks.find((b) => b.kind === "table" && b.rowPhotos?.some(Boolean));
  const rowPhotos = rowPhotoBlock && rowPhotoBlock.kind === "table" ? (rowPhotoBlock.rowPhotos ?? []).filter((p): p is string => !!p) : [];

  const isIconFallback = slide.sectionKey === "manager_duties" && !hasPhotos;
  const fit = fitSlide(slide.blocks, contentColWidth(hasPhotos || rowPhotos.length > 0));
  const showSidePanel = hasPhotos || isIconFallback || rowPhotos.length > 0;

  const panelPct = rowPhotos.length > 0 ? 24 : rowCount > 5 ? 26 : 34;
  const panelPx = Math.round(912 * panelPct / 100);
  const panelWidth = !showSidePanel ? "0%" : isIconFallback ? "27%" : `${panelPct}%`;
  const bleedPhotos = rowPhotos.length > 0 ? rowPhotos : slide.photos;

  return (
    <div className="relative w-full h-full bg-white flex flex-col overflow-hidden">
      <div
        className="absolute font-bold pointer-events-none select-none"
        style={{ bottom: 12, left: -4, fontSize: 190, lineHeight: 1, color: NAVY, opacity: 0.05, zIndex: 0 }}
        aria-hidden="true"
      >
        {slide.pageNo}
      </div>
      <div
        className="absolute pointer-events-none select-none"
        style={{ top: "50%", left: "50%", transform: "translate(-50%, -50%)", opacity: 0.05, zIndex: 0 }}
        aria-hidden="true"
      >
        <EltizamLogo height={175} />
      </div>

      <div className="relative shrink-0 flex items-center justify-between px-5" style={{ height: 56 }} dir="ltr">
        <EltizamLogo height={38} />
        {source.logos.slide ? (
          <PreparedLogo set={source.logos.slide} bg="light" height={38} maxWidth={190} />
        ) : (
          <div className="font-bold text-gray-900 tracking-wide" style={{ fontSize: 15 }}>{source.siteName.toUpperCase()}</div>
        )}
        <div className="absolute bottom-0 left-0 right-0" style={{ height: 2, background: HEADER_GRADIENT }} />
      </div>

      <div className="px-6 pt-4 pb-1" dir="rtl">
        <h3 className="font-bold text-right" style={{ fontSize: 26, color: NAVY }}>{slide.title}</h3>
        <div className="mt-1.5" style={{ width: 60, height: 4, borderRadius: 2, background: `linear-gradient(to left, ${NAVY}, ${LIME})` }} />
      </div>

      <div dir="rtl" className="flex-1 flex gap-4 overflow-hidden px-6 pt-3">
        <div className="flex-1 overflow-y-auto">
         <div className="flex flex-col gap-3.5">
          {slide.blocks.length === 0 && <p className="text-gray-300" style={{ fontSize: 17 }}>— لسه فاضية —</p>}

          {slide.blocks.map((b, bi) => {
            if (b.kind === "title") return <h4 key={bi} className="text-gray-900 font-bold text-right" style={{ fontSize: 20 }}>{b.text}</h4>;
            if (b.kind === "text") return <p key={bi} className="text-gray-900 leading-relaxed whitespace-pre-wrap text-right" style={{ fontSize: 17 }}>{b.text || "—"}</p>;
            if (b.kind === "bullets") {
              const density = isIconFallback ? (b.items.length >= 8 ? { font: 14.5, gap: 11, circle: 24, circleFont: 10.5 } : b.items.length >= 6 ? { font: 16, gap: 14, circle: 28, circleFont: 11.5 } : { font: 19, gap: 24, circle: 34, circleFont: 14 }) : bulletMetrics(fit.font);
              return (
                <ul
                  key={bi}
                  dir="rtl"
                  className="text-gray-900 leading-relaxed"
                  style={{
                    listStyle: "none",
                    padding: 0,
                    fontSize: density.font,
                    display: isIconFallback ? "grid" : "flex",
                    gridTemplateColumns: isIconFallback ? "1fr 1fr" : undefined,
                    columnGap: isIconFallback ? 14 : undefined,
                    flexDirection: isIconFallback ? undefined : "column",
                    gap: isIconFallback ? undefined : density.gap,
                  }}
                >
                  {b.items.length > 0 ? b.items.map((it, i) => isPara(it) ? (
                    <li key={i} className="text-right leading-relaxed whitespace-pre-wrap" style={{ marginBottom: isIconFallback ? density.gap * 0.6 : 0, gridColumn: isIconFallback ? "1 / -1" : undefined }}>{paraText(it)}</li>
                  ) : (
                    <li key={i} className="flex items-start gap-2" style={{ marginBottom: isIconFallback ? density.gap * 0.6 : 0 }}>
                      <span
                        className="shrink-0 flex items-center justify-center font-bold rounded-full"
                        style={{ width: density.circle, height: density.circle, fontSize: density.circleFont, color: LIME, background: `linear-gradient(135deg, ${NAVY}, #24304f)` }}
                      >
                        {pointNumber(b.items, b.start, i)}
                      </span>
                      <span className="text-right flex-1">
                        {it.includes("\n") && it.slice(it.indexOf("\n") + 1).trim() ? (
                          <>
                            <span className="block">{it.slice(0, it.indexOf("\n"))}</span>
                            <span className="block text-gray-500 leading-snug" style={{ fontSize: "0.82em", marginTop: 2 }}>{it.slice(it.indexOf("\n") + 1)}</span>
                          </>
                        ) : it.split("\n")[0]}
                      </span>
                    </li>
                  )) : <li className="text-gray-400">لا يوجد حتى الآن هذا الشهر</li>}
                </ul>
              );
            }
            if (b.kind === "manpower") return <ManpowerBlock key={bi} block={b} />;
            if (b.kind === "table" && b.style === "stats") {
              return (
                <div key={bi} className="flex gap-2.5" dir="rtl">
                  {b.rows.map((row, ri) => (
                    <div key={ri} className="flex-1 rounded-xl p-4 text-center" style={{ background: "#f7f8f3" }}>
                      <div className="font-bold" style={{ fontSize: 34, color: NAVY }}>
                        {row[1]}
                      </div>
                      <div className="text-gray-500 mt-1" style={{ fontSize: 14 }}>{row[0]}</div>
                    </div>
                  ))}
                </div>
              );
            }
            return (
              <table key={bi} dir="rtl" className="w-full border-collapse" style={{ fontSize: 15 }}>
                <thead>
                  <tr>
                    <th className="px-3 py-2 border border-gray-200" style={{ background: NAVY, color: "white" }}>م</th>
                    {b.headers.map((h, i) => <th key={i} className="px-3 py-2 border border-gray-200" style={{ background: NAVY, color: "white" }}>{h}</th>)}
                    {b.cellPhotos && <th className="px-3 py-2 border border-gray-200" style={{ background: NAVY, color: "white", width: 92 }}>الصورة</th>}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.length > 0 ? b.rows.map((row, ri) => {
                    const isHighlight = b.highlightRows?.includes(ri);
                    return (
                      <tr key={ri} style={!isHighlight && ri % 2 === 1 ? { background: "#fafafa" } : undefined}>
                        <td className="px-3 py-2 border border-gray-200 text-center font-bold" style={{ background: LIME, color: NAVY }}>{isHighlight ? "" : (b.start ?? 1) + ri}</td>
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className="px-3 py-2 border border-gray-200 text-center"
                            style={isHighlight ? { background: LIME, color: NAVY, fontWeight: 700 } : { color: "#111827" }}
                          >
                            {cell}
                          </td>
                        ))}
                        {b.cellPhotos && (
                          <td className="px-2 py-1 border border-gray-200 text-center">
                            {b.cellPhotos[ri]
                              ? <div className="inline-block rounded-md overflow-hidden align-middle" style={{ width: 76, height: 48 }}><PhotoTile src={b.cellPhotos[ri]!} /></div>
                              : <span className="text-gray-300">—</span>}
                          </td>
                        )}
                      </tr>
                    );
                  }) : (
                    <tr><td colSpan={b.headers.length + 1 + (b.cellPhotos ? 1 : 0)} className="text-gray-400 px-2 py-3 text-center border border-gray-200">لا يوجد حتى الآن هذا الشهر</td></tr>
                  )}
                </tbody>
              </table>
            );
          })}
         </div>
        </div>

        {showSidePanel && (
          <div
            className="shrink-0 relative rounded-lg overflow-hidden"
            style={{ width: panelWidth, background: isIconFallback ? "linear-gradient(160deg, #11192B, #1f2c4d)" : "transparent" }}
          >
            {isIconFallback && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-2">
                <RoleIcon />
                <span className="text-center" style={{ fontSize: 10, color: "#c9d2e3" }}>{slide.title}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {showSidePanel && !isIconFallback && bleedPhotos.length > 0 && <PhotoBleedPanel photos={bleedPhotos} width={24 + panelPx} />}

      <div className="relative shrink-0 flex items-center justify-between px-6" style={{ height: 42 }}>
        <div className="absolute top-0 left-0 right-0" style={{ height: 1, background: FOOTER_GRADIENT, opacity: 0.6 }} />
        <div className="text-gray-400" style={{ fontSize: 13 }}>تقرير الأمن الشهري - {monthLabelAr}</div>
        <div className="font-bold" style={{ fontSize: 24, color: NAVY }}>{slide.pageNo}</div>
      </div>
    </div>
  );
}

const DESIGN_W = 960;
const DESIGN_H = 540;

export function SlideStage({ children }: { children: React.ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 400, h: 225 });

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w <= 0 || h <= 0) return;
      let boxW = w;
      let boxH = boxW * (9 / 16);
      if (boxH > h) {
        boxH = h;
        boxW = boxH * (16 / 9);
      }
      setSize({ w: boxW, h: boxH });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outerRef} className="w-full h-full flex items-center justify-center overflow-hidden">
      <div className="relative overflow-hidden rounded shadow-2xl" style={{ width: size.w, height: size.h }}>
        <div
          style={{
            width: DESIGN_W,
            height: DESIGN_H,
            transform: `scale(${size.w / DESIGN_W})`,
            transformOrigin: "top left",
            position: "absolute",
            top: 0,
            left: 0,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

export default function MonthlyReportSlidePreview({ source, onClose }: { source: MonthlyReportSourceData; onClose: () => void }) {
  const slides = buildReportSlides(source);
  const [index, setIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);

  const slide = slides[index];

  function go(delta: number) {
    setIndex((i) => Math.max(0, Math.min(slides.length - 1, i + delta)));
  }
  function handleTouchStart(e: React.TouchEvent) { setTouchStartX(e.touches[0].clientX); }
  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
    setTouchStartX(null);
  }

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] flex items-center justify-center"
      style={{ background: "rgba(0,0,0,0.85)", fontFamily: "Calibri, Carlito, 'Segoe UI', sans-serif" }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <button onClick={onClose} aria-label="إغلاق" className="absolute top-4 left-4 z-30 text-white/90 bg-white/15 rounded-full p-2.5 active:scale-90"><X size={18} /></button>

      <div className="w-full h-full max-w-md flex flex-col">
        <div className="flex gap-1 px-3 pt-3 shrink-0">
          {slides.map((_, i) => (
            <div key={i} className="flex-1 h-[3px] rounded-full overflow-hidden bg-white/20">
              <div className="h-full bg-white" style={{ width: i <= index ? "100%" : "0%", opacity: i <= index ? 1 : 0 }} />
            </div>
          ))}
        </div>

        <div className="flex-1 relative flex items-center justify-center px-2 overflow-hidden">
          <button aria-label="السابق" onClick={() => go(-1)} className="absolute inset-y-0 right-0 w-1/3 z-10" />
          <button aria-label="التالي" onClick={() => go(1)} className="absolute inset-y-0 left-0 w-1/3 z-10" />

          <SlideStage>
            {slide.kind === "cover" && <CoverSlide slide={slide} source={source} />}
            {slide.kind === "divider" && <DividerSlide slide={slide} source={source} />}
            {slide.kind === "thankyou" && <ThankYouSlide source={source} />}
            {slide.kind === "content" && <ContentSlide slide={slide} source={source} />}
          </SlideStage>
        </div>

        <div className="flex items-center justify-center gap-1.5 py-3 shrink-0 text-white/40 text-[11px]">اسحب يمينًا أو يسارًا، أو اضغط على الطرف للتنقّل</div>
      </div>
    </div>
  );
}
