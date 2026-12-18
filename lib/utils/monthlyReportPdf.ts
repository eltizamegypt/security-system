import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { jsPDF as JsPDFType } from "jspdf";
import { buildReportSlides,type MonthlyReportSourceData } from "./monthlyReportData";
import { CoverSlide,DividerSlide,ThankYouSlide,ContentSlide } from "@/components/monthly-report/MonthlyReportSlidePreview";

const PX_W = 960;
const PX_H = 540;

function waitForImages(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll("img"));
  return Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
    )
  ).then(() => undefined);
}

export async function renderEachSlide(
  source: MonthlyReportSourceData,
  handler: (container: HTMLElement, index: number, total: number) => void | Promise<void>,
): Promise<void> {
  const slides = buildReportSlides(source);

  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-99999px";
  container.style.top = "0";
  container.style.width = `${PX_W}px`;
  container.style.height = `${PX_H}px`;
  container.style.overflow = "hidden";
  container.style.fontFamily = "Calibri, Carlito, 'Segoe UI', sans-serif";
  document.body.appendChild(container);
  await document.fonts.ready.catch(() => {});

  const root = createRoot(container);

  try {
    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      const el =
        slide.kind === "cover" ? createElement(CoverSlide, { slide, source }) :
        slide.kind === "divider" ? createElement(DividerSlide, { slide, source }) :
        slide.kind === "thankyou" ? createElement(ThankYouSlide, { source }) :
        createElement(ContentSlide, { slide, source });

      root.render(createElement("div", { key: i, style: { width: PX_W, height: PX_H, position: "relative" } }, el));
      await new Promise((r) => setTimeout(r, 30));
      await waitForImages(container);
      await new Promise((r) => setTimeout(r, 30));
      await new Promise((r) => setTimeout(r, 120));
      await waitForImages(container);
      await new Promise((r) => setTimeout(r, 30));

      await handler(container, i, slides.length);
    }
  } finally {
    root.unmount();
    document.body.removeChild(container);
  }
}

export async function snapshotSlide(container: HTMLElement): Promise<string> {
  const html2canvas = (await import("html2canvas-pro")).default;
  const canvas = await html2canvas(container, { width: PX_W, height: PX_H, useCORS: true, scale: 2, backgroundColor: "#ffffff" });
  return canvas.toDataURL("image/jpeg", 0.92);
}

export async function captureReportSlides(
  source: MonthlyReportSourceData,
  onSlide: (imgData: string, index: number, total: number) => void | Promise<void>,
): Promise<void> {
  await renderEachSlide(source, async (container, i, total) => {
    await onSlide(await snapshotSlide(container), i, total);
  });
}

async function buildMonthlyReportPdf(source: MonthlyReportSourceData): Promise<JsPDFType> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [PX_W, PX_H] });
  await captureReportSlides(source, (imgData, i) => {
    if (i > 0) pdf.addPage([PX_W, PX_H], "landscape");
    pdf.addImage(imgData, "JPEG", 0, 0, PX_W, PX_H);
  });
  return pdf;
}

export async function exportMonthlyReportPdf(source: MonthlyReportSourceData): Promise<void> {
  const pdf = await buildMonthlyReportPdf(source);
  const monthLabel = new Date(source.year, source.month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  pdf.save(`Monthly-Report-${source.siteName}-${monthLabel}.pdf`);
}
