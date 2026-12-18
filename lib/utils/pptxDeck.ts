import { cleanText,type TextUnit } from "./pptxTextExtract";

export type DeckSlide = { bg: string; texts: TextUnit[] };

const IN = 96;
const PT = 0.75;
const r4 = (n: number) => Math.round(n * 10000) / 10000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const fin = (n: number, fallback = 0) => (Number.isFinite(n) ? n : fallback);

function bgData(uri: string): string {
  return uri.replace(/^data:/, "");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildDeck(PptxGenJS: any, slides: DeckSlide[], meta: { title: string }) {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.title = meta.title;
  pptx.company = "Eltizam Egypt";
  pptx.author = "Eltizam Egypt - Security Management";

  for (const sd of slides) {
    const slide = pptx.addSlide();
    slide.background = { data: bgData(sd.bg) };

    for (const u of sd.texts) {
      const text = cleanText(u.text ?? "");
      if (!text.trim()) continue;
      const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
      const x = r4(clamp(fin(u.x) / IN, -2, 12)), y = r4(clamp(fin(u.y) / IN, -2, 8));
      const w = r4(clamp(fin(u.w) / IN, 0.05, 14)), h = r4(clamp(fin(u.h) / IN, 0.05, 10));
      const fontSize = Math.min(400, Math.max(1, r2(fin(u.fontPx, 16) * fin(u.pptScale, 1) * PT)));
      const opts: Record<string, unknown> = {
        x, y, w, h,
        fontFace: u.hasArabic ? "Arial" : "Calibri",
        fontSize,
        bold: u.bold,
        italic: u.italic,
        color: u.color,
        align: u.align,
        valign: u.multiline ? "top" : "middle",
        margin: 0,
        wrap: u.multiline,
        fit: "none",
        rtlMode: u.rtl,
        lang: u.hasArabic ? "ar-EG" : "en-US",
      };
      if (u.multiline) opts.lineSpacing = r2(fin(u.lineHeightPx, 20) * PT);
      if (u.alpha < 0.98) opts.transparency = Math.min(100, Math.max(0, Math.round((1 - u.alpha) * 100)));
      slide.addText(text, opts);
    }
  }
  return pptx;
}

const MAGIC: { ext: string; test: (b: Uint8Array) => boolean }[] = [
  { ext: "jpeg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: "png", test: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { ext: "gif", test: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 },
];
const extOf = (name: string) => name.split(".").pop()!.toLowerCase();

export async function finalizePptx(data: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const JSZip = (await import("jszip")).default;
  const src = await JSZip.loadAsync(data);

  const f = src.file("ppt/presentation.xml");
  if (f) {
    let xml = await f.async("string");
    const m = xml.match(/<p:notesMasterIdLst>[\s\S]*?<\/p:notesMasterIdLst>/);
    if (m && xml.indexOf(m[0]) > xml.indexOf("<p:sldIdLst>")) {
      xml = xml.replace(m[0], "");
      xml = xml.replace("</p:sldMasterIdLst>", "</p:sldMasterIdLst>" + m[0]);
      src.file("ppt/presentation.xml", xml);
    }
  }

  const rename = new Map<string, string>();
  for (const name of Object.keys(src.files)) {
    if (src.files[name].dir || !name.startsWith("ppt/media/")) continue;
    const bytes = await src.files[name].async("uint8array");
    const real = MAGIC.find((k) => k.test(bytes))?.ext;
    if (real && real !== extOf(name) && !(real === "jpeg" && extOf(name) === "jpg")) {
      const dot = name.lastIndexOf(".");
      let target = `${name.slice(0, dot)}.${real}`;
      while (src.files[target] || Array.from(rename.values()).includes(target)) target = `${name.slice(0, dot)}-${rename.size}.${real}`;
      rename.set(name, target);
    }
  }
  const relFiles = Object.keys(src.files).filter((n) => n.endsWith(".rels"));
  const relXml = new Map<string, string>();
  for (const n of relFiles) relXml.set(n, await src.files[n].async("string"));
  rename.forEach((to, from) => {
    const fromBase = from.slice("ppt/media/".length), toBase = to.slice("ppt/media/".length);
    relXml.forEach((xml, n) => { if (xml.includes(`media/${fromBase}`)) relXml.set(n, xml.split(`media/${fromBase}"`).join(`media/${toBase}"`)); });
  });

  const out = new JSZip();
  const ct = src.file("[Content_Types].xml");
  if (ct) out.file("[Content_Types].xml", await ct.async("uint8array"), { createFolders: false });
  for (const name of Object.keys(src.files)) {
    if (src.files[name].dir || name === "[Content_Types].xml") continue;
    if (rename.has(name)) { out.file(rename.get(name)!, await src.files[name].async("uint8array"), { createFolders: false }); continue; }
    if (relXml.has(name)) { out.file(name, relXml.get(name)!, { createFolders: false }); continue; }
    out.file(name, await src.files[name].async("uint8array"), { createFolders: false });
  }
  return out.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

const INT_ATTRS = new Set(["x", "y", "cx", "cy", "w", "sz", "lIns", "tIns", "rIns", "bIns", "val", "spcPts", "marL", "indent", "rot"]);

export async function validatePptx(data: ArrayBuffer | Uint8Array, expectedSlides: number): Promise<string[]> {
  const problems: string[] = [];
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(data);
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  const nameSet = new Set(names);

  const ct = await zip.file("[Content_Types].xml")?.async("string");
  if (!ct) return ["[Content_Types].xml مفقود"];
  const defaults = new Set(Array.from(ct.matchAll(/<Default Extension="([^"]+)"/g)).map((m) => m[1].toLowerCase()));
  const overrides = new Set(Array.from(ct.matchAll(/<Override PartName="([^"]+)"/g)).map((m) => m[1]));

  const contentTypeOf = (n: string) => {
    const o = ct.match(new RegExp(`<Override PartName="/${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" ContentType="([^"]+)"`));
    if (o) return o[1];
    const d = ct.match(new RegExp(`<Default Extension="${extOf(n)}" ContentType="([^"]+)"`, "i"));
    return d ? d[1] : null;
  };
  for (const n of names.filter((x) => x.startsWith("ppt/media/"))) {
    const bytes = await zip.file(n)!.async("uint8array");
    const real = MAGIC.find((k) => k.test(bytes))?.ext;
    const ext = extOf(n);
    if (!real) problems.push(`صورة غير معروفة الصيغة: ${n}`);
    else if (real !== ext && !(real === "jpeg" && ext === "jpg")) problems.push(`امتداد الصورة لا يطابق محتواها (${ext} ← ${real}): ${n}`);
    const type = contentTypeOf(n) ?? "";
    if (real && !type.includes(real === "jpeg" ? "jp" : real)) problems.push(`نوع محتوى الصورة لا يطابق محتواها: ${n} (${type})`);
  }
  if (names[0] !== "[Content_Types].xml") problems.push("[Content_Types].xml ليس أول جزء في الحزمة");
  if (Object.keys(zip.files).some((n) => zip.files[n].dir)) problems.push("الحزمة فيها مدخلات مجلدات");

  const parser = new DOMParser();
  let slideCount = 0;
  for (const n of names) {
    if (n === "[Content_Types].xml") continue;
    const ext = n.split(".").pop()!.toLowerCase();
    if (!defaults.has(ext) && !overrides.has("/" + n)) problems.push(`جزء بلا نوع محتوى: ${n}`);

    if (ext === "xml" || ext === "rels") {
      const xml = await zip.file(n)!.async("string");
      const doc = parser.parseFromString(xml, "application/xml");
      if (doc.getElementsByTagName("parsererror").length) { problems.push(`XML غير سليم: ${n}`); continue; }

      if (ext === "rels") {
        const base = n.replace(/_rels\/[^/]*\.rels$/, "");
        for (const rel of Array.from(doc.getElementsByTagName("Relationship"))) {
          if (rel.getAttribute("TargetMode") === "External") continue;
          const target = rel.getAttribute("Target") ?? "";
          const full = target.startsWith("/") ? target.slice(1) : new URL(target, "http://x/" + base).pathname.slice(1);
          if (!nameSet.has(full)) problems.push(`علاقة تشير لجزء غير موجود: ${n} → ${target}`);
        }
      }

      if (/^ppt\/slides\/slide\d+\.xml$/.test(n)) {
        slideCount++;
        if (/NaN|undefined|Infinity/.test(xml)) problems.push(`قيمة غير رقمية داخل ${n}`);
        for (const el of Array.from(doc.getElementsByTagName("*"))) {
          for (const a of Array.from(el.attributes)) {
            if (INT_ATTRS.has(a.name) && el.tagName !== "a:alpha" && /^-?[\d.]+(e\d+)?$/i.test(a.value) && !/^-?\d+$/.test(a.value)) {
              if (el.tagName === "a:ext" || el.tagName === "a:off" || el.tagName === "a:rPr" || el.tagName === "a:bodyPr" || el.tagName === "a:spcPts") problems.push(`قيمة غير صحيحة ${a.name}="${a.value}" في ${n}`);
            }
          }
        }
        for (const rp of Array.from(doc.getElementsByTagName("a:rPr"))) {
          const sz = Number(rp.getAttribute("sz") ?? "1800");
          if (!Number.isInteger(sz) || sz < 100 || sz > 400000) problems.push(`حجم خط غير صالح (${sz}) في ${n}`);
        }
        for (const ext of Array.from(doc.getElementsByTagName("a:ext"))) {
          const cx = Number(ext.getAttribute("cx")), cy = Number(ext.getAttribute("cy"));
          if (!(cx >= 0) || !(cy >= 0)) problems.push(`أبعاد سالبة/غير صالحة في ${n}`);
        }
      }
    }
  }
  if (slideCount !== expectedSlides) problems.push(`عدد الشرايح ${slideCount} بدل ${expectedSlides}`);
  return problems;
}
