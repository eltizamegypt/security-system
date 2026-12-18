import type ExcelJS from "exceljs";

const NAVY  = "FF0E1A2C";
const LIME  = "FFC4DA00";
const WHITE = "FFFFFFFF";
const TITLE_NAVY = "FF002060";
const FONT_TITLE = "BreveTitle-Black";
const FONT_DATA  = "BreveSansTitle-Light";

export type RoleRow = {
  name: string;
  contractual: number;
  dailyPresent: (number | null)[];
};

export type EquipmentRow = {
  name: string;
  contractual: number;
  dailyAvailable: (number | null)[];
};

export type MonthlyExcelInput = {
  siteName: string;
  monthLabel: string;
  year: number;
  daysInMonth: number;
  dayNames: string[];
  dates: string[];
  roles: RoleRow[];
  equipment: EquipmentRow[];
  lastUpdatedDay: number;
  siteLogoUrl?: string | null;
  pendingDays?: number[];
};

const PENDING_AMBER = "FFFCE7B8";

function thinBorder() {
  const side = { style: "thin" as const, color: { argb: "FFD9D9D9" } };
  return { top: side, bottom: side, left: side, right: side };
}

function styleCell(cell: ExcelJS.Cell, opts: { fill?: string; color?: string; sz?: number; bold?: boolean }) {
  const { fill, color = "FF000000", sz = 40, bold = false } = opts;
  if (fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
  cell.font = { name: FONT_DATA, size: sz, bold, color: { argb: color } };
  cell.alignment = { horizontal: "center", vertical: "middle" };
  cell.border = thinBorder();
}

export async function generateMonthlyAttendanceWorkbook(input: MonthlyExcelInput): Promise<ExcelJS.Workbook> {
  const { siteName, monthLabel, year, daysInMonth, dayNames, dates, roles, equipment, lastUpdatedDay, siteLogoUrl, pendingDays = [] } = input;
  const pendingSet = new Set(pendingDays);

  const totalCol = daysInMonth + 3;
  const fullCol  = daysInMonth + 4;
  const shortCol = daysInMonth + 5;
  const lastCol  = shortCol;

  const ExcelJSMod = (await import("exceljs")).default;
  const workbook = new ExcelJSMod.Workbook();
  const ws = workbook.addWorksheet(siteName.slice(0, 31), { views: [{ zoomScale: 25, rightToLeft: false }] });

  ws.getColumn(1).width = 65;
  ws.getColumn(2).width = 28;
  for (let d = 0; d < daysInMonth; d++) ws.getColumn(3 + d).width = 20;
  ws.getColumn(totalCol).width = 20;
  ws.getColumn(fullCol).width = 24;
  ws.getColumn(shortCol).width = 20;

  ws.getRow(1).height = 165;
  ws.mergeCells(1, 1, 1, 2);

  const titleCell = ws.getCell(1, 3);
  titleCell.value = `${siteName} - Security Monthly Attendance Sheet`;
  titleCell.font = { name: FONT_TITLE, size: 60, bold: true, color: { argb: TITLE_NAVY } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.mergeCells(1, 3, 1, totalCol - 1);

  const badgeCell = ws.getCell(1, totalCol);
  ws.mergeCells(1, totalCol, 1, shortCol);
  if (siteLogoUrl) {
    try {
      const resp = await fetch(siteLogoUrl);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const ext = siteLogoUrl.toLowerCase().endsWith("jpg") || siteLogoUrl.toLowerCase().endsWith("jpeg") ? "jpeg" : "png";
        const imgId = workbook.addImage({ buffer: buf, extension: ext as "png" | "jpeg" });
        ws.addImage(imgId, { tl: { col: totalCol - 1 + 0.3, row: 0.15 }, ext: { width: 130, height: 130 } });
      }
    } catch {
      badgeCell.value = siteName.toUpperCase().split(/\s+/).join(" · ");
      badgeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };
      badgeCell.font = { name: FONT_TITLE, size: 30, bold: true, color: { argb: WHITE } };
      badgeCell.alignment = { horizontal: "center", vertical: "middle" };
    }
  } else {
    badgeCell.value = siteName.toUpperCase().split(/\s+/).join(" · ");
    badgeCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF000000" } };
    badgeCell.font = { name: FONT_TITLE, size: 30, bold: true, color: { argb: WHITE } };
    badgeCell.alignment = { horizontal: "center", vertical: "middle" };
  }

  ws.getRow(2).height = 142;
  styleCell(ws.getCell(2, 1), { fill: NAVY, color: WHITE, sz: 55 });
  ws.getCell(2, 1).value = monthLabel;
  ws.mergeCells(2, 1, 2, 2);
  styleCell(ws.getCell(2, 3), { fill: NAVY, color: WHITE, sz: 40 });
  ws.getCell(2, 3).value = year;
  ws.mergeCells(2, 3, 2, 2 + daysInMonth);
  for (let c = 3; c <= 2 + daysInMonth; c++) styleCell(ws.getCell(2, c), { fill: NAVY, color: WHITE, sz: 40 });
  styleCell(ws.getCell(2, totalCol), { fill: NAVY, color: WHITE, sz: 40 });
  ws.getCell(2, totalCol).value = year;
  ws.mergeCells(2, totalCol, 3, shortCol);

  ws.getRow(3).height = 134;
  styleCell(ws.getCell(3, 1), { fill: LIME, color: NAVY, sz: 40 });
  ws.getCell(3, 1).value = "Day";
  ws.mergeCells(3, 1, 3, 2);
  dayNames.forEach((d, i) => {
    const cell = ws.getCell(3, 3 + i);
    styleCell(cell, { fill: LIME, color: NAVY, sz: 35 });
    cell.value = d;
  });

  ws.getRow(4).height = 134;
  styleCell(ws.getCell(4, 1), { fill: LIME, color: NAVY, sz: 40 });
  ws.getCell(4, 1).value = "Date";
  styleCell(ws.getCell(4, 2), { fill: NAVY, color: WHITE, sz: 45 });
  ws.getCell(4, 2).value = "Man.";
  dates.forEach((d, i) => {
    const cell = ws.getCell(4, 3 + i);
    styleCell(cell, { fill: LIME, color: NAVY, sz: 26 });
    cell.value = d;
  });
  const totalHeaderCell = ws.getCell(4, totalCol);
  styleCell(totalHeaderCell, { fill: NAVY, color: WHITE, sz: 26 }); totalHeaderCell.value = "Total";
  totalHeaderCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  const fullHeaderCell = ws.getCell(4, fullCol);
  styleCell(fullHeaderCell, { fill: NAVY, color: WHITE, sz: 26 }); fullHeaderCell.value = "Full manpower";
  fullHeaderCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  const shortHeaderCell = ws.getCell(4, shortCol);
  styleCell(shortHeaderCell, { fill: NAVY, color: WHITE, sz: 26 }); shortHeaderCell.value = "Shortage";
  shortHeaderCell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };

  let r = 5;
  const firstDataRow = r;

  roles.forEach((role) => {
    ws.getRow(r).height = 134;
    styleCell(ws.getCell(r, 1), { fill: LIME, color: NAVY, sz: 40 }); ws.getCell(r, 1).value = role.name;
    styleCell(ws.getCell(r, 2), { fill: NAVY, color: WHITE, sz: 45 }); ws.getCell(r, 2).value = role.contractual;
    let total = 0;
    for (let d = 0; d < daysInMonth; d++) {
      const dayNo = d + 1;
      const isPending = pendingSet.has(dayNo);
      const val = d < lastUpdatedDay ? (role.dailyPresent[d] ?? 0) : null;
      if (val !== null) total += val;
      const cell = ws.getCell(r, 3 + d);
      if (isPending && val === null) {
        styleCell(cell, { fill: PENDING_AMBER, color: "FF8A5A00", sz: 40 });
        cell.value = "؟";
      } else {
        styleCell(cell, { sz: 40 });
        if (val !== null) cell.value = val;
      }
    }
    const fullManpower = role.contractual * daysInMonth;
    const shortage = Math.max(0, fullManpower - total);
    styleCell(ws.getCell(r, totalCol), { sz: 35 }); ws.getCell(r, totalCol).value = total;
    styleCell(ws.getCell(r, fullCol),  { sz: 35 }); ws.getCell(r, fullCol).value  = fullManpower;
    styleCell(ws.getCell(r, shortCol), { sz: 35, color: shortage > 0 ? "FFC00000" : "FF375623" });
    ws.getCell(r, shortCol).value = shortage;
    r++;
  });

  ws.getRow(r).height = 134;
  styleCell(ws.getCell(r, 1), { fill: NAVY, color: WHITE, sz: 40 }); ws.getCell(r, 1).value = "Total";
  styleCell(ws.getCell(r, 2), { fill: NAVY, color: WHITE, sz: 45 }); ws.getCell(r, 2).value = roles.reduce((s, x) => s + x.contractual, 0);
  for (let d = 0; d < daysInMonth; d++) {
    const cell = ws.getCell(r, 3 + d);
    if (d < lastUpdatedDay) {
      styleCell(cell, { fill: NAVY, color: WHITE, sz: 35 });
      cell.value = roles.reduce((s, x) => s + (x.dailyPresent[d] ?? 0), 0);
    } else {
      styleCell(cell, { sz: 35 });
    }
  }
  const grandTotal = roles.reduce((s, x) => s + x.dailyPresent.slice(0, lastUpdatedDay).reduce((a: number, b) => a + (b ?? 0), 0), 0);
  const grandFull  = roles.reduce((s, x) => s + x.contractual * daysInMonth, 0);
  styleCell(ws.getCell(r, totalCol), { fill: NAVY, color: WHITE, sz: 35 }); ws.getCell(r, totalCol).value = grandTotal;
  styleCell(ws.getCell(r, fullCol),  { fill: NAVY, color: WHITE, sz: 35 }); ws.getCell(r, fullCol).value  = grandFull;
  styleCell(ws.getCell(r, shortCol), { fill: NAVY, color: WHITE, sz: 35 }); ws.getCell(r, shortCol).value = Math.max(0, grandFull - grandTotal);
  r++;

  ws.getRow(r).height = 115;
  const eqTitle = ws.getCell(r, 1);
  eqTitle.value = "Equipment";
  eqTitle.font = { name: FONT_TITLE, size: 60, bold: true, color: { argb: TITLE_NAVY } };
  eqTitle.alignment = { horizontal: "center", vertical: "middle" };
  ws.mergeCells(r, 1, r, lastCol);
  r++;

  equipment.forEach((eq) => {
    ws.getRow(r).height = 134;
    styleCell(ws.getCell(r, 1), { fill: LIME, color: NAVY, sz: 40 }); ws.getCell(r, 1).value = eq.name;
    styleCell(ws.getCell(r, 2), { fill: NAVY, color: WHITE, sz: 45 }); ws.getCell(r, 2).value = eq.contractual;
    let total = 0;
    for (let d = 0; d < daysInMonth; d++) {
      const dayNo = d + 1;
      const isPending = pendingSet.has(dayNo);
      const val = d < lastUpdatedDay ? (eq.dailyAvailable[d] ?? 0) : null;
      if (val !== null) total += val;
      const cell = ws.getCell(r, 3 + d);
      if (isPending && val === null) {
        styleCell(cell, { fill: PENDING_AMBER, color: "FF8A5A00", sz: 40 });
        cell.value = "؟";
      } else {
        styleCell(cell, { sz: 40 });
        if (val !== null) cell.value = val;
      }
    }
    const fullQty = eq.contractual * daysInMonth;
    styleCell(ws.getCell(r, totalCol), { sz: 35 }); ws.getCell(r, totalCol).value = total;
    styleCell(ws.getCell(r, fullCol),  { sz: 35 }); ws.getCell(r, fullCol).value  = fullQty;
    styleCell(ws.getCell(r, shortCol), { sz: 35 }); ws.getCell(r, shortCol).value = Math.max(0, fullQty - total);
    r++;
  });

  if (pendingDays.length > 0) {
    ws.getRow(r).height = 90;
    const noteCell = ws.getCell(r, 1);
    noteCell.value = `؟ = يوم مسجّل فعلاً بس لسه منتظر اعتماد مدير الموقع (مش مفيش تسجيل خالص) — أيام: ${pendingDays.join(", ")}`;
    noteCell.font = { name: FONT_DATA, size: 26, italic: true, color: { argb: "FF8A5A00" } };
    noteCell.alignment = { horizontal: "right", vertical: "middle" };
    noteCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PENDING_AMBER } };
    ws.mergeCells(r, 1, r, lastCol);
    r++;
  }

  ws.views = [{ state: "frozen", xSplit: 2, ySplit: firstDataRow - 1, zoomScale: 25 }];

  try {
    const resp = await fetch("/eltizam-logo.png");
    if (resp.ok) {
      const buf = await resp.arrayBuffer();
      const imgId = workbook.addImage({ buffer: buf, extension: "png" });
      ws.addImage(imgId, { tl: { col: 0.3, row: 0.08 }, ext: { width: 190, height: 155 } });
    }
  } catch {
  }

  return workbook;
}

export async function downloadWorkbook(workbook: ExcelJS.Workbook, filename: string) {
  const buf = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
