import type { MonthlyReportSourceData } from "./monthlyReportData";
import { renderEachSlide,snapshotSlide } from "./monthlyReportPdf";
import { extractAndHideText } from "./pptxTextExtract";
import { buildDeck,finalizePptx,validatePptx,type DeckSlide } from "./pptxDeck";

export type PptxExportMode = "editable" | "images";

function fileTitle(source: MonthlyReportSourceData) {
  const monthLabel = new Date(source.year, source.month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const site = source.siteName.replace(/[’‘'"“”]/g, "").trim();
  return `Monthly-Report-${site}-${monthLabel}`;
}

async function exportImageDeck(source: MonthlyReportSourceData, name: string) {
  const PptxGenJS = (await import("pptxgenjs")).default;
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.title = name;
  await renderEachSlide(source, async (container) => {
    const img = await snapshotSlide(container);
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addImage({ data: img, x: 0, y: 0, w: 10, h: 5.625 });
  });
  await pptx.writeFile({ fileName: `${name}.pptx` });
}

export async function exportMonthlyReportPptx(source: MonthlyReportSourceData): Promise<PptxExportMode> {
  const name = fileTitle(source);
  const slides: DeckSlide[] = [];
  await renderEachSlide(source, async (container) => {
    const texts = extractAndHideText(container);
    const bg = await snapshotSlide(container);
    slides.push({ bg, texts });
  });

  try {
    const PptxGenJS = (await import("pptxgenjs")).default;
    const pptx = buildDeck(PptxGenJS, slides, { title: name });
    const data = await finalizePptx((await pptx.write({ outputType: "arraybuffer" })) as ArrayBuffer);
    const problems = await validatePptx(data, slides.length);
    if (problems.length > 0) throw new Error(problems.slice(0, 5).join(" | "));
    const blob = new Blob([data as BlobPart], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}.pptx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return "editable";
  } catch (e) {
    console.warn("[pptx] الملف القابل للتعديل فشل التحقق — التحويل لنسخة الصور:", e);
    await exportImageDeck(source, name);
    return "images";
  }
}
