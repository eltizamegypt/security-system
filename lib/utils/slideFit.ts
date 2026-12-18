import type { ReportBodyBlock } from "./monthlyReportData";

export const BODY_W = 912;
export const BODY_H = 361;
export const MIN_FONT = 13;
export const MAX_FONT = 19;
const CHAR_W = 0.42;
const LINE_H = 1.625;
const BLOCK_GAP = 14;
const PANEL_GAP = 16;
const SCROLLBAR_SAFETY = 8;
const TABLE_HEAD = 42;
const tableRowH = (b: Extract<ReportBodyBlock, { kind: "table" }>) => (b.cellPhotos ? 62 : 40);

export function contentColWidth(hasPanel: boolean): number {
  return (hasPanel ? BODY_W - Math.round(BODY_W * 0.34) - PANEL_GAP : BODY_W) - SCROLLBAR_SAFETY;
}

export function bulletMetrics(font: number) {
  return {
    font,
    circle: Math.round(font * 1.8),
    circleFont: Math.round(font * 0.74 * 2) / 2,
    gap: Math.round((font - 8) * 2.1),
  };
}

import { isPara,paraText,pointNumber } from "@/lib/utils/slideItems";

function linesFor(text: string, font: number, width: number): number {
  const cpl = Math.max(6, Math.floor(width / (font * CHAR_W)));
  return (text ?? "").split("\n").reduce((n, part) => n + Math.max(1, Math.ceil(part.length / cpl)), 0);
}

function itemHeight(text: string, font: number, colW: number): number {
  const m = bulletMetrics(font);
  if (isPara(text)) return Math.max(linesFor(paraText(text), font, colW) * font * LINE_H, font * LINE_H);
  const textW = colW - m.circle - 8;
  return Math.max(linesFor(text, font, textW) * font * LINE_H, m.circle);
}

export function bulletsHeight(items: string[], font: number, colW: number): number {
  const m = bulletMetrics(font);
  const list = items.length > 0 ? items : ["—"];
  return list.reduce((s, it) => s + itemHeight(it, font, colW), 0) + m.gap * (list.length - 1);
}

function blockHeight(b: ReportBodyBlock, font: number, colW: number): number {
  if (b.kind === "title") return 34;
  if (b.kind === "text") return linesFor(b.text || "—", 17, colW) * 17 * LINE_H;
  if (b.kind === "bullets") return bulletsHeight(b.items, font, colW);
  if (b.kind === "manpower") return 260;
  if (b.kind === "table") return b.style === "stats" ? 100 : TABLE_HEAD + Math.max(1, b.rows.length) * tableRowH(b);
  return 40;
}

function totalHeight(blocks: ReportBodyBlock[], font: number, colW: number): number {
  return blocks.reduce((s, b) => s + blockHeight(b, font, colW), 0) + BLOCK_GAP * Math.max(0, blocks.length - 1);
}

export function fitSlide(blocks: ReportBodyBlock[], colW: number): { font: number; fits: boolean } {
  for (let f = MAX_FONT; f >= MIN_FONT; f -= 0.5) {
    if (totalHeight(blocks, f, colW) <= BODY_H) return { font: f, fits: true };
  }
  return { font: MIN_FONT, fits: false };
}

type TableBlock = Extract<ReportBodyBlock, { kind: "table" }>;
type Unit = { b: ReportBodyBlock; i?: number; h: number };

const splittableTable = (b: ReportBodyBlock): b is TableBlock =>
  b.kind === "table" && b.style !== "stats" && b.rows.length > 1 && !b.rowPhotos?.some(Boolean);

export function paginateBlocks(blocks: ReportBodyBlock[], colW: number): ReportBodyBlock[][] {
  if (fitSlide(blocks, colW).fits) return [blocks];

  const f = MIN_FONT;
  const gapBetweenItems = bulletMetrics(f).gap;
  const units: Unit[] = [];
  for (const b of blocks) {
    if (b.kind === "bullets" && b.items.length > 1) b.items.forEach((it, i) => units.push({ b, i, h: itemHeight(it, f, colW) }));
    else if (splittableTable(b)) b.rows.forEach((_, i) => units.push({ b, i, h: tableRowH(b) }));
    else units.push({ b, h: blockHeight(b, f, colW) });
  }
  const extraBefore = (prev: Unit | undefined, u: Unit): number => {
    if (u.i === undefined) return prev ? BLOCK_GAP : 0;
    const same = !!prev && prev.b === u.b;
    if (u.b.kind === "bullets") return same ? gapBetweenItems : prev ? BLOCK_GAP : 0;
    return same ? 0 : (prev ? BLOCK_GAP : 0) + TABLE_HEAD;
  };

  let total = 0;
  units.forEach((u, idx) => { total += u.h + extraBefore(units[idx - 1], u); });

  const pack = (target: number | null): Unit[][] => {
    const out: Unit[][] = [[]];
    let acc = 0;
    units.forEach((u) => {
      const cur = out[out.length - 1];
      const extra = extraBefore(cur[cur.length - 1], u);
      if (cur.length > 0 && (acc + extra + u.h > BODY_H || (target !== null && acc + extra + u.h / 2 > target))) {
        const last = cur[cur.length - 1];
        const carry = last && last.b.kind === "title" ? [cur.pop() as Unit] : [];
        out.push([...carry, u]);
        const carryH = carry.reduce((sum, c) => sum + c.h, 0) + (carry.length ? BLOCK_GAP : 0);
        acc = carryH + u.h + (u.i !== undefined && u.b.kind === "table" ? TABLE_HEAD : 0);
      } else {
        cur.push(u);
        acc += extra + u.h;
      }
    });
    return out;
  };

  const minParts = pack(null).length;
  let parts = pack(null);
  for (const slack of [1, 1.05, 1.1, 1.15, 1.2, 1.3]) {
    const attempt = pack((total / minParts) * slack);
    if (attempt.length <= minParts) { parts = attempt; break; }
  }

  return parts
    .filter((p) => p.length > 0)
    .map((part) => {
      const out: ReportBodyBlock[] = [];
      const srcOf = new Map<ReportBodyBlock, ReportBodyBlock>();
      part.forEach((u) => {
        if (u.i === undefined) { out.push(u.b); return; }
        const prev = out[out.length - 1];
        const same = prev && srcOf.get(prev) === u.b;
        if (u.b.kind === "bullets") {
          const src = u.b;
          if (same && prev.kind === "bullets") prev.items.push(src.items[u.i]);
          else { const nb: ReportBodyBlock = { kind: "bullets", items: [src.items[u.i]], start: pointNumber(src.items, src.start, u.i) }; srcOf.set(nb, src); out.push(nb); }
        } else if (u.b.kind === "table") {
          const src = u.b;
          if (same && prev.kind === "table") {
            prev.rows.push(src.rows[u.i]);
            if (prev.cellPhotos) prev.cellPhotos.push(src.cellPhotos?.[u.i] ?? null);
          } else {
            const nb: ReportBodyBlock = {
              kind: "table", headers: src.headers, rows: [src.rows[u.i]], style: src.style,
              cellPhotos: src.cellPhotos ? [src.cellPhotos[u.i] ?? null] : undefined,
              start: (src.start ?? 1) + u.i,
            };
            srcOf.set(nb, src);
            out.push(nb);
          }
        }
      });
      return out;
    });
}
