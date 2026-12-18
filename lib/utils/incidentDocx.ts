import {
Document,
Packer,
Paragraph,
TextRun,
Table,
TableRow,
TableCell,
WidthType,
BorderStyle,
ShadingType,
AlignmentType,
VerticalAlign,
ImageRun,
} from "docx";
import fs from "fs";
import path from "path";
import type { IncidentReportData } from "@/components/incidents/IncidentReportVisual";

const NAVY = "0E1A2C";
const LIME = "C4DA00";
const BORDER = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
const CELL_BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
const AR_FONT = "Calibri";
const EN_TITLE_FONT = "BreveTitle-Black";

function run(text: string, opts: { size?: number; bold?: boolean; color?: string; font?: string } = {}) {
  return new TextRun({
    text,
    bold: opts.bold ?? true,
    size: (opts.size ?? 12) * 2,
    color: opts.color ?? "111827",
    font: opts.font ?? AR_FONT,
    rightToLeft: true,
  });
}

function centeredPara(children: TextRun[], align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER) {
  return new Paragraph({ children, alignment: align, bidirectional: true });
}

function multilineRuns(text: string, opts: { size?: number; bold?: boolean; color?: string; font?: string } = {}) {
  const lines = (text || "—").split(/\r?\n/);
  const runs: TextRun[] = [];
  lines.forEach((line, i) => {
    if (i > 0) runs.push(new TextRun({ text: "", break: 1 }));
    runs.push(run(line, opts));
  });
  return runs;
}

function sectionHeaderRow(ar: string, en: string, colSpan: number) {
  return new TableRow({
    children: [
      new TableCell({
        columnSpan: colSpan,
        shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" },
        borders: CELL_BORDERS,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        children: [centeredPara([run(`${ar} — ${en}`, { size: 14, color: "FFFFFF" })])],
      }),
    ],
  });
}

function fieldRow(label: string, value: string, longText = false) {
  return new TableRow({
    children: [
      new TableCell({
        width: { size: 30, type: WidthType.PERCENTAGE },
        shading: { fill: LIME, type: ShadingType.CLEAR, color: "auto" },
        borders: CELL_BORDERS,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [centeredPara([run(label, { size: 12, color: NAVY })])],
      }),
      new TableCell({
        width: { size: 70, type: WidthType.PERCENTAGE },
        borders: CELL_BORDERS,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 60, bottom: 60, left: 80, right: 80 },
        children: [centeredPara([run(value || "—", { size: 12 })], longText ? AlignmentType.RIGHT : AlignmentType.CENTER)],
      }),
    ],
  });
}

function pairedFieldRow(l1: string, v1: string, l2: string, v2: string) {
  const lbl = (t: string) =>
    new TableCell({
      width: { size: 20, type: WidthType.PERCENTAGE },
      shading: { fill: LIME, type: ShadingType.CLEAR, color: "auto" },
      borders: CELL_BORDERS,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 50, bottom: 50, left: 60, right: 60 },
      children: [centeredPara([run(t, { size: 12, color: NAVY })])],
    });
  const val = (t: string) =>
    new TableCell({
      width: { size: 30, type: WidthType.PERCENTAGE },
      borders: CELL_BORDERS,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 50, bottom: 50, left: 60, right: 60 },
      children: [centeredPara([run(t || "—", { size: 12 })])],
    });
  return new TableRow({ children: [lbl(l1), val(v1), lbl(l2), val(v2)] });
}

async function fetchImageBuffer(url: string): Promise<Buffer | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  } catch {
    return null;
  }
}

export async function generateIncidentDocx(data: IncidentReportData): Promise<Buffer> {
  const dt = data.incidentDateTime ? new Date(data.incidentDateTime) : null;
  const dateStr = dt ? dt.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }) : "—";
  const timeStr = dt ? dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "—";

  let eltizamLogoBuf: Buffer | null = null;
  try {
    eltizamLogoBuf = fs.readFileSync(path.join(process.cwd(), "public", "eltizam-logo.png"));
  } catch {
    eltizamLogoBuf = null;
  }
  const siteLogoBuf = data.siteLogoUrl ? await fetchImageBuffer(data.siteLogoUrl) : null;

  const headerCells: TableCell[] = [];
  headerCells.push(
    new TableCell({
      width: { size: 20, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      verticalAlign: VerticalAlign.CENTER,
      children: siteLogoBuf
        ? [new Paragraph({ children: [new ImageRun({ data: siteLogoBuf, transformation: { width: 70, height: 50 }, type: "png" })], alignment: AlignmentType.CENTER })]
        : [new Paragraph({ text: "" })],
    })
  );
  headerCells.push(
    new TableCell({
      width: { size: 60, type: WidthType.PERCENTAGE },
      borders: CELL_BORDERS,
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 100, bottom: 100 },
      children: [
        centeredPara([run("INCIDENT REPORT", { size: 22, color: "000000", font: EN_TITLE_FONT })]),
        centeredPara([run("تقرير حادث", { size: 20, color: "000000", bold: true })]),
      ],
    })
  );
  headerCells.push(
    new TableCell({
      width: { size: 20, type: WidthType.PERCENTAGE },
      borders: { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } },
      verticalAlign: VerticalAlign.CENTER,
      children: eltizamLogoBuf
        ? [new Paragraph({ children: [new ImageRun({ data: eltizamLogoBuf, transformation: { width: 90, height: 55 }, type: "png" })], alignment: AlignmentType.CENTER })]
        : [new Paragraph({ text: "" })],
    })
  );
  const headerTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [new TableRow({ children: headerCells })],
  });

  const reportInfoTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 58, type: WidthType.PERCENTAGE },
    alignment: AlignmentType.CENTER,
    rows: [
      sectionHeaderRow("بيانات التقرير", "Report Information", 2),
      fieldRow("رقم التقرير", data.code),
      fieldRow("التقرير بواسطة", data.preparerName),
      fieldRow("المسمى الوظيفى", data.preparerTitle),
      fieldRow("تاريخ التقرير", data.reportDate),
      fieldRow("الموقع", data.siteName),
    ],
  });

  const incidentDetailsTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      sectionHeaderRow("تفاصيل الحادث", "Incident Details", 4),
      pairedFieldRow("نوع الحادث", data.categoryName, "تاريخ الحادث", dateStr),
      pairedFieldRow("مكان الحادث", data.locationFree ?? "", "توقيت الحادث", timeStr),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            shading: { fill: LIME, type: ShadingType.CLEAR, color: "auto" },
            borders: CELL_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            children: [centeredPara([run("وصف الحادث", { size: 12, color: NAVY })])],
          }),
          new TableCell({
            columnSpan: 3,
            borders: CELL_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            children: [centeredPara(multilineRuns(data.description || "—", { size: 12 }), AlignmentType.RIGHT)],
          }),
        ],
      }),
      pairedFieldRow("اسم المبلغ", data.reportedByName, "وظيفته", data.reportedByTitle),
      pairedFieldRow("اسم متلقي البلاغ", data.receivedByName, "وظيفته", data.receivedByTitle),
      new TableRow({
        children: [
          new TableCell({
            width: { size: 20, type: WidthType.PERCENTAGE },
            shading: { fill: LIME, type: ShadingType.CLEAR, color: "auto" },
            borders: CELL_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            children: [centeredPara([run("الجهة المعنية بالحادث", { size: 12, color: NAVY })])],
          }),
          new TableCell({
            columnSpan: 3,
            borders: CELL_BORDERS,
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 60, bottom: 60, left: 80, right: 80 },
            children: [centeredPara(multilineRuns(data.concernedParty || "—", { size: 12 }), AlignmentType.RIGHT)],
          }),
        ],
      }),
    ],
  });

  const actionsTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [centeredPara([run("الإجراءات العاجلة / الفورية — Immediate Action", { size: 14, color: "FFFFFF" })])] }),
          new TableCell({ width: { size: 50, type: WidthType.PERCENTAGE }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [centeredPara([run("التوصيات — Recommendation", { size: 14, color: "FFFFFF" })])] }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [centeredPara(multilineRuns(data.immediateAction || "—", { size: 12 }), AlignmentType.CENTER)] }),
          new TableCell({ borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [centeredPara(multilineRuns(data.recommendations || "—", { size: 12 }), AlignmentType.CENTER)] }),
        ],
      }),
    ],
  });

  const photoBuffers = (await Promise.all(data.photos.slice(0, 4).map(fetchImageBuffer))).filter((b): b is Buffer => !!b);
  const photosSection: (Table | Paragraph)[] = [];
  photosSection.push(
    new Table({
      visuallyRightToLeft: true,
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [sectionHeaderRow("صور الحادث", "Incident Photos", 1)],
    })
  );
  if (photoBuffers.length > 0) {
    const cellWidthPct = 100 / photoBuffers.length;
    const pxSize = Math.round(480 / photoBuffers.length);
    photosSection.push(
      new Table({
        visuallyRightToLeft: true,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: photoBuffers.map(
              (buf) =>
                new TableCell({
                  width: { size: cellWidthPct, type: WidthType.PERCENTAGE },
                  borders: CELL_BORDERS,
                  verticalAlign: VerticalAlign.CENTER,
                  margins: { top: 40, bottom: 40, left: 20, right: 20 },
                  children: [new Paragraph({ children: [new ImageRun({ data: buf, transformation: { width: pxSize, height: pxSize }, type: "jpg" })], alignment: AlignmentType.CENTER })],
                })
            ),
          }),
        ],
      })
    );
  } else {
    photosSection.push(
      new Table({
        visuallyRightToLeft: true,
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({ borders: CELL_BORDERS, children: [centeredPara([run("—", { size: 12, bold: false, color: "6b7280" })])] }),
            ],
          }),
        ],
      })
    );
  }

  const sigHeaderRow = new TableRow({
    children: [
      new TableCell({ width: { size: 18, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, children: [new Paragraph({ text: "" })] }),
      new TableCell({ width: { size: 27.3, type: WidthType.PERCENTAGE }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 50, bottom: 50, left: 40, right: 40 }, children: [centeredPara([run("Prepared by — مقدم الطلب", { size: 11, color: "FFFFFF" })])] }),
      new TableCell({ width: { size: 27.3, type: WidthType.PERCENTAGE }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 50, bottom: 50, left: 40, right: 40 }, children: [centeredPara([run("Security site manager — مدير أمن الموقع", { size: 11, color: "FFFFFF" })])] }),
      new TableCell({ width: { size: 27.3, type: WidthType.PERCENTAGE }, shading: { fill: NAVY, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 50, bottom: 50, left: 40, right: 40 }, children: [centeredPara([run("Project manager — مدير المشروع", { size: 11, color: "FFFFFF" })])] }),
    ],
  });
  const sigRows = ([
    ["Name — الإسم", data.projectManagerName, data.preparerName, data.reportedByName],
    ["Signature — التوقيع", data.projectManagerName, data.preparerName, data.reportedByName],
    ["Date — التاريخ", data.reportDate, data.reportDate, data.reportDate],
  ] as [string, string, string, string][]).map(
    ([rowLabel, pm, sm, prep]) =>
      new TableRow({
        children: [
          new TableCell({ shading: { fill: LIME, type: ShadingType.CLEAR, color: "auto" }, borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 40, bottom: 40, left: 40, right: 40 }, children: [centeredPara([run(rowLabel, { size: 11, color: NAVY })])] }),
          new TableCell({ borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 40, bottom: 40, left: 40, right: 40 }, children: [centeredPara([run(prep, { size: 12 })])] }),
          new TableCell({ borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 40, bottom: 40, left: 40, right: 40 }, children: [centeredPara([run(sm, { size: 12 })])] }),
          new TableCell({ borders: CELL_BORDERS, verticalAlign: VerticalAlign.CENTER, margins: { top: 40, bottom: 40, left: 40, right: 40 }, children: [centeredPara([run(pm, { size: 12 })])] }),
        ],
      })
  );
  const signatureTable = new Table({
    visuallyRightToLeft: true,
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [sigHeaderRow, ...sigRows],
  });

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          headerTable,
          new Paragraph({ text: "" }),
          reportInfoTable,
          new Paragraph({ text: "" }),
          incidentDetailsTable,
          new Paragraph({ text: "" }),
          actionsTable,
          new Paragraph({ text: "" }),
          ...photosSection,
          new Paragraph({ text: "" }),
          signatureTable,
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
