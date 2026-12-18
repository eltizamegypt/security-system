export type TextUnit = {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontPx: number;
  lineHeightPx: number;
  bold: boolean;
  italic: boolean;
  color: string;
  alpha: number;
  align: "left" | "right" | "center";
  rtl: boolean;
  multiline: boolean;
  hasArabic: boolean;
  pptScale: number;
};

const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
// eslint-disable-next-line no-control-regex
const XML_BAD = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const ZERO_WIDTH_ISO = /[​﻿]/g;

export function cleanText(s: string): string {
  return s.replace(XML_BAD, "").replace(ZERO_WIDTH_ISO, "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/g, "").replace(/(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "$1");
}

function parseColor(c: string): { hex: string; alpha: number } {
  const m = c.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/);
  if (!m) return { hex: "000000", alpha: 1 };
  const h = (v: string) => Math.max(0, Math.min(255, Math.round(parseFloat(v)))).toString(16).padStart(2, "0");
  let alpha = 1;
  if (m[4] !== undefined) alpha = m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { hex: (h(m[1]) + h(m[2]) + h(m[3])).toUpperCase(), alpha: Number.isFinite(alpha) ? alpha : 1 };
}

function isDecorative(el: Element, root: Element): boolean {
  for (let n: Element | null = el; n && n !== root.parentElement; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.display === "none" || cs.visibility === "hidden") return true;
    if (parseFloat(cs.opacity) < 0.9) return true;
    if (n.getAttribute("aria-hidden") === "true") return true;
    if (n.tagName === "SVG" || n.tagName === "svg" || n.tagName === "STYLE" || n.tagName === "SCRIPT") return true;
  }
  return false;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function arialScale(text: string, cs: CSSStyleDeclaration, fontPx: number): number {
  try {
    measureCtx = measureCtx ?? document.createElement("canvas").getContext("2d");
    if (!measureCtx) return 1;
    const flat = text.replace(/\n/g, " ");
    const base = `${cs.fontStyle} ${cs.fontWeight} ${fontPx}px`;
    measureCtx.font = `${base} ${cs.fontFamily}`;
    const own = measureCtx.measureText(flat).width;
    measureCtx.font = `${base} Arial`;
    const arial = measureCtx.measureText(flat).width;
    if (!(own > 0) || !(arial > 0)) return 1;
    return Math.max(0.7, Math.min(1, own / arial));
  } catch {
    return 1;
  }
}

export function extractAndHideText(root: HTMLElement): TextUnit[] {
  const rootRect = root.getBoundingClientRect();
  const units: TextUnit[] = [];
  const hide: HTMLElement[] = [];

  const all = Array.from(root.querySelectorAll<HTMLElement>("*"));
  for (const el of all) {
    const direct = Array.from(el.childNodes).filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== "");
    if (direct.length === 0) continue;
    if (isDecorative(el, root)) continue;

    const cs = getComputedStyle(el);
    const pre = cs.whiteSpace.startsWith("pre");

    let raw = "";
    for (const n of Array.from(el.childNodes)) {
      if (n.nodeType === Node.TEXT_NODE) raw += n.textContent ?? "";
      else if ((n as Element).tagName === "BR") raw += "\n";
    }
    let text = pre ? raw : raw.replace(/[ \t\r\f\v]+/g, " ").replace(/ ?\n ?/g, "\n");
    text = cleanText(text).replace(/^\s+|\s+$/g, "");
    if (!text) continue;
    if (cs.textTransform === "uppercase") text = text.toUpperCase();

    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    const lineTops: number[] = [];
    let firstH = 0;
    for (const n of direct) {
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const rc of Array.from(range.getClientRects())) {
        if (rc.width <= 0 || rc.height <= 0) continue;
        l = Math.min(l, rc.left); t = Math.min(t, rc.top); r = Math.max(r, rc.right); b = Math.max(b, rc.bottom);
        if (!lineTops.some((x) => Math.abs(x - rc.top) < rc.height * 0.5)) lineTops.push(rc.top);
        if (rc.top <= t + 0.5) firstH = rc.height;
      }
    }
    if (!Number.isFinite(l)) continue;

    const fontPx = parseFloat(cs.fontSize) || 16;
    const lineH = cs.lineHeight === "normal" || !Number.isFinite(parseFloat(cs.lineHeight)) ? fontPx * 1.22 : parseFloat(cs.lineHeight);
    const lines = Math.max(lineTops.length, text.split("\n").length);
    const multiline = lines > 1;
    const rtl = cs.direction === "rtl";

    let align: TextUnit["align"] = "left";
    const ta = cs.textAlign;
    if (ta === "center") align = "center";
    else if (ta === "right") align = "right";
    else if (ta === "left") align = "left";
    else align = rtl ? "right" : "left";

    let x = l - rootRect.left, w = r - l;
    const slackX = Math.max(6, fontPx * 0.5);
    let y: number, h: number;
    const blockLike = ["block", "flex", "list-item", "table-cell", "grid"].includes(cs.display);
    if (multiline && blockLike) {
      const er = el.getBoundingClientRect();
      const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
      x = er.left - rootRect.left + padL;
      w = er.width - padL - padR;
    }
    if (multiline) {
      y = t - rootRect.top - Math.max(0, (lineH - firstH) / 2);
      h = lines * lineH;
      w += 2;
      if (align === "right") x -= 2;
    } else {
      const cy = (t + b) / 2 - rootRect.top;
      h = Math.max(lineH, b - t);
      y = cy - h / 2;
      const extra = slackX * 2;
      if (align === "left") w += extra;
      else if (align === "right") { x -= extra; w += extra; }
      else { x -= extra / 2; w += extra; }
    }
    if (w <= 0 || h <= 0) continue;
    if (x + w < 0 || y + h < 0 || x > rootRect.width || y > rootRect.height) continue;

    const { hex, alpha } = parseColor(cs.color);
    units.push({
      text, x, y, w, h, fontPx, lineHeightPx: lineH,
      bold: parseInt(cs.fontWeight, 10) >= 600 || cs.fontWeight === "bold",
      italic: cs.fontStyle === "italic",
      color: hex, alpha, align, rtl, multiline, hasArabic: ARABIC.test(text),
      pptScale: ARABIC.test(text) ? arialScale(text, cs, fontPx) * (multiline ? 0.95 : 0.97) : 1,
    });
    hide.push(el);
  }

  for (const el of hide) {
    el.style.setProperty("color", "transparent", "important");
    el.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    el.style.setProperty("text-shadow", "none", "important");
  }
  return units;
}
