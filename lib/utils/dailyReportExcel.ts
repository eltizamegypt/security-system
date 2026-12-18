import type ExcelJS from "exceljs";
import { fetchSiteLogoForLight } from "@/lib/utils/logos";
import type { SupabaseClient } from "@supabase/supabase-js";
import { downloadWorkbook } from "./monthlyAttendanceExcel";
import { counterFieldsFor,fetchAllCategoryFields,CategoryField } from "./dailyEvents";
import { operationalToday } from "./operationalDay";
import { isSysField,sysBinding,SYS_COL_WIDTH,CUSTOM_COL_WIDTH } from "./reportSheetSchema";

const CANONICAL_SHEET_ORDER = [
  "site_violations",
  "open_doors",
  "occupied_units",
  "furnished_units",
  "project_risks",
  "units_under_finishing",
  "car_counter",
  "lost_found",
  "worker_timeliness_violations",
  "client_complaints",
  "daily_damaged",
  "general",
  "training_sessions",
  "notable_achievements",
  "hse_training",
];

const LIGHT_HEADER_ARGB = new Set(["FFFFFF00", "FFFFC000", "FF00B050", "FF0070C0"]);

const NAVY = "FF0E1A2C";
const LIME = "FFC4DA00";
const WHITE = "FFFFFFFF";
const TITLE_COLOR = "FF1F3964";
const FONT_TITLE = "BreveTitle-Black";
const FONT_DATA = "BreveTitle-Black";
const DONE_BG = "FFD9F2E3";
const DONE_FG = "FF0E7C4A";
const HOLD_BG = "FFFBDCDC";
const HOLD_FG = "FFC00000";

function thinBorder() {
  const side = { style: "thin" as const, color: { argb: "FFD9D9D9" } };
  return { top: side, bottom: side, left: side, right: side };
}

function headerCell(cell: ExcelJS.Cell, text: string, fill = NAVY, color = WHITE) {
  cell.value = text;
  cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } };
  cell.font = { name: FONT_TITLE, size: 14, bold: true, color: { argb: color } };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  cell.border = thinBorder();
}

function dataCell(cell: ExcelJS.Cell, value: unknown, opts: { fill?: string; color?: string } = {}) {
  if (value !== null && value !== undefined && value !== "") cell.value = value as ExcelJS.CellValue;
  if (opts.fill) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: opts.fill } };
  cell.font = { name: FONT_DATA, size: 12, color: { argb: opts.color ?? "FF000000" } };
  cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  cell.border = thinBorder();
}

function statusCellStyle(status: string | null): { fill?: string; color?: string } {
  if (status === "DONE") return { fill: DONE_BG, color: DONE_FG };
  if (status === "HOLD") return { fill: HOLD_BG, color: HOLD_FG };
  return {};
}

function toArgb(hex: string | null): string | null {
  if (!hex) return null;
  const clean = hex.replace("#", "").toUpperCase();
  return clean.length === 6 ? `FF${clean}` : null;
}

function formatCustomValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "نعم" : "لا";
  return String(value);
}

const PHOTO_SUBCOL_WIDTH = 15;
const PHOTO_DISPLAY_PX = 88;

type ImageCropper = (buf: ArrayBuffer, outSize?: number) => Promise<ArrayBuffer | null>;
let serverImageCropper: ImageCropper | null = null;

async function cropToSquareJpeg(buf: ArrayBuffer, outSize = 320): Promise<ArrayBuffer | null> {
  if (typeof window === "undefined") {
    return serverImageCropper ? serverImageCropper(buf, outSize) : null;
  }
  try {
    const blob = new Blob([buf]);
    const url = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("image load failed"));
      im.src = url;
    });
    const size = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - size) / 2;
    const sy = (img.naturalHeight - size) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext("2d");
    URL.revokeObjectURL(url);
    if (!ctx) return null;
    ctx.drawImage(img, sx, sy, size, size, 0, 0, outSize, outSize);
    const outBlob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!outBlob) return null;
    return await outBlob.arrayBuffer();
  } catch {
    return null;
  }
}

async function embedPhotoThumbnails(
  workbook: ExcelJS.Workbook,
  ws: ExcelJS.Worksheet,
  entries: MonthlyReportEntry[],
  photoColStart: number,
  startRow: number
) {
  const MAX_INLINE = 3;

  const POOL = 4;
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      const i = next++;
      await embedOne(entries[i], i);
    }
  };
  const embedOne = async (e: MonthlyReportEntry, i: number) => {
    {
      if (e.photos.length === 0) return;
      const r = startRow + i;

      const urls = e.photos.slice(0, MAX_INLINE);
      const squares = await Promise.all(
        urls.map(async (url) => {
          try {
            const resp = await fetch(url);
            if (!resp.ok) return null;
            const raw = await resp.arrayBuffer();
            return await cropToSquareJpeg(raw);
          } catch {
            return null;
          }
        })
      );
      if (!squares.some(Boolean)) return;

      ws.getRow(r).height = Math.ceil(PHOTO_DISPLAY_PX / 1.33) + 10;

      squares.forEach((buf, j) => {
        if (!buf) return;
        const imgId = workbook.addImage({ buffer: buf, extension: "jpeg" });
        ws.addImage(imgId, {
          tl: { col: photoColStart - 1 + j + 0.1, row: r - 1 + 0.06 },
          ext: { width: PHOTO_DISPLAY_PX, height: PHOTO_DISPLAY_PX },
        });
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL, entries.length) }, worker));
}

async function addLogos(workbook: ExcelJS.Workbook, ws: ExcelJS.Worksheet, siteLogoUrl?: string | null) {
  try {
    const resp = await fetch("/eltizam-logo.png");
    if (resp.ok) {
      const buf = await resp.arrayBuffer();
      const imgId = workbook.addImage({ buffer: buf, extension: "png" });
      ws.addImage(imgId, { tl: { col: 0.2, row: 0.05 }, ext: { width: 60, height: 50 } });
    }
  } catch {
  }
  if (siteLogoUrl) {
    try {
      const resp = await fetch(siteLogoUrl);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const ext = siteLogoUrl.toLowerCase().endsWith("jpg") || siteLogoUrl.toLowerCase().endsWith("jpeg") ? "jpeg" : "png";
        const imgId = workbook.addImage({ buffer: buf, extension: ext as "png" | "jpeg" });
        ws.addImage(imgId, { tl: { col: (ws.columnCount || 10) - 1.2, row: 0.05 }, ext: { width: 60, height: 50 } });
      }
    } catch {
    }
  }
}

export type MonthlyReportEntry = {
  id: string;
  entry_time: string | null;
  description: string | null;
  location_free: string | null;
  location_unit: string | null;
  location_building: string | null;
  entry_status: string | null;
  action_taken: string | null;
  responsibilityName: string | null;
  reporterName: string | null;
  receiverName: string | null;
  hasPhoto: boolean;
  photos: string[];
  counter_payload: Record<string, number> | null;
  custom_fields: Record<string, unknown> | null;
  includeInMonthlyReport: boolean;
};

export type ExportSheetField = {
  id: string;
  group_id: string | null;
  field_key: string;
  label_ar: string;
  field_type: string;
  color: string | null;
  display_order: number;
};
export type ExportSheetGroup = {
  id: string;
  label_ar: string;
  color: string | null;
  display_order: number;
};
export type ExportSheet = {
  code: string;
  section_kind: "log" | "counter";
  export_target: "daily_report" | "operations" | "none";
  nameAr: string;
  sheetName: string;
  title: string;
  config: { hasNotesCol?: boolean; notesColumns?: string[] };
  display_order: number;
  groups: ExportSheetGroup[];
  fields: ExportSheetField[];
};

export type MonthlyReportData = {
  siteName: string;
  siteLogoUrl: string | null;
  year: number;
  month: number;
  daysInMonth: number;
  visibleDays: number;
  counterFieldLabels: Record<string, { key: string; label: string }[]>;
  logFieldsByCategory: Record<string, CategoryField[]>;
  sheetsForExport: ExportSheet[];
  byCategory: Record<string, MonthlyReportEntry[]>;
  counterByCategoryAndDay: Record<string, (Record<string, number> | null)[]>;
};

export async function fetchMonthlyReportData(
  supabase: SupabaseClient,
  siteId: string,
  siteName: string,
  year: number,
  month: number,
  scope?: import("./reportScope").ReportScope
): Promise<MonthlyReportData> {
  const memberIds = scope?.unified ? scope.memberSiteIds : [siteId];
  const daysInMonth = new Date(year, month, 0).getDate();
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const to = `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth).padStart(2, "0")}`;

  const todayOp = operationalToday();
  const isCurrentMonth = todayOp.slice(0, 7) === `${year}-${String(month).padStart(2, "0")}`;
  const visibleDays = isCurrentMonth ? parseInt(todayOp.slice(8, 10), 10) : daysInMonth;

  const siteLogoForReport = await fetchSiteLogoForLight(supabase, siteId);

  type CatRow = {
    id: string; code: string; section_kind: "log" | "counter"; name_ar: string | null;
    display_order: number | null;
    export_target: string | null; export_sheet_name: string | null;
    export_title: string | null; export_config: { hasNotesCol?: boolean; notesColumns?: string[] } | null;
  };
  const { data: catRowsRaw } = await supabase
    .from("ref_report_categories")
    .select("id, code, section_kind, name_ar, display_order, export_target, export_sheet_name, export_title, export_config")
    .eq("status", "active")
    .eq("site_id", siteId);
  const catRows = (catRowsRaw ?? []) as CatRow[];
  const categoryIds = catRows.map((c) => c.id);
  const fieldsByCategoryId = await fetchAllCategoryFields(supabase, categoryIds);

  const { data: groupRowsRaw } = categoryIds.length
    ? await supabase
        .from("report_category_field_groups")
        .select("id, category_id, label_ar, color, display_order")
        .in("category_id", categoryIds)
        .eq("status", "active")
        .order("display_order")
    : { data: [] };
  const groupRows = (groupRowsRaw ?? []) as { id: string; category_id: string; label_ar: string; color: string | null; display_order: number }[];

  const counterFieldLabels: Record<string, { key: string; label: string }[]> = {};
  const logFieldsByCategory: Record<string, CategoryField[]> = {};
  const counterCodes = new Set(catRows.filter((c) => c.section_kind === "counter").map((c) => c.code));
  catRows.forEach((c) => {
    const nonSys = (fieldsByCategoryId[c.id] ?? []).filter((f) => !isSysField(f.field_key));
    counterFieldLabels[c.code] = nonSys.length > 0
      ? nonSys.map((f) => ({ key: f.field_key, label: f.label_ar }))
      : counterFieldsFor(c.code);
    logFieldsByCategory[c.code] = nonSys;
  });

  const sheetsForExport: ExportSheet[] = catRows.map((c) => ({
    code: c.code,
    section_kind: c.section_kind,
    export_target: (c.export_target ?? "none") as ExportSheet["export_target"],
    nameAr: c.name_ar ?? c.export_sheet_name ?? c.code,
    sheetName: c.export_sheet_name ?? c.code,
    title: c.export_title ?? c.export_sheet_name ?? c.code,
    config: c.export_config ?? {},
    display_order: c.display_order ?? 0,
    groups: groupRows
      .filter((g) => g.category_id === c.id)
      .map((g) => ({ id: g.id, label_ar: g.label_ar, color: g.color, display_order: g.display_order }))
      .sort((a, b) => a.display_order - b.display_order),
    fields: (fieldsByCategoryId[c.id] ?? [])
      .map((f) => ({
        id: f.id, group_id: f.group_id, field_key: f.field_key, label_ar: f.label_ar,
        field_type: f.field_type, color: f.color, display_order: f.display_order,
      }))
      .sort((a, b) => a.display_order - b.display_order),
  }));

  const { data: reports } = await supabase
    .from("daily_reports")
    .select("id, operational_date, site_id")
    .in("site_id", memberIds)
    .gte("operational_date", from)
    .lte("operational_date", to);

  const dateByReportId: Record<string, string> = {};
  const siteByReportId: Record<string, string> = {};
  (reports ?? []).forEach((r: { id: string; operational_date: string; site_id: string }) => {
    dateByReportId[r.id] = r.operational_date;
    siteByReportId[r.id] = r.site_id;
  });
  const reportIds = (reports ?? []).map((r: { id: string }) => r.id);

  const { data: pointRows } = await supabase.from("deployment_points").select("id, name").in("site_id", memberIds);
  const pointNameById: Record<string, string> = Object.fromEntries(
    ((pointRows ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name])
  );

  const byCategory: Record<string, MonthlyReportEntry[]> = {};
  const counterByCategoryAndDay: Record<string, (Record<string, number> | null)[]> = {};
  counterCodes.forEach((code) => { counterByCategoryAndDay[code as string] = new Array(daysInMonth).fill(null); });

  if (reportIds.length > 0) {
    const { data: entries } = await supabase
      .from("daily_report_entries")
      .select(
        "id, daily_report_id, entry_time, description, monthly_report_description_override, location_free, location_point_id, location_unit, location_building, entry_status, action_taken, responsibility_text, reporter_text, receiver_text, counter_payload, custom_fields, include_in_monthly_report, is_achievement, ref_report_categories(code), ref_responsibilities(name_ar), reporter:reporter_id(full_name_ar), operator:operator_id(full_name), receiver:receiver_id(full_name_ar)"
      )
      .in("daily_report_id", reportIds)
      .order("entry_time", { ascending: true });

    type Raw = {
      id: string;
      daily_report_id: string;
      entry_time: string | null;
      description: string | null;
      monthly_report_description_override: string | null;
      location_free: string | null;
      location_point_id: string | null;
      location_unit: string | null;
      location_building: string | null;
      entry_status: string | null;
      action_taken: string | null;
      responsibility_text: string | null;
      reporter_text: string | null;
      receiver_text: string | null;
      counter_payload: Record<string, number> | null;
      custom_fields: Record<string, unknown> | null;
      include_in_monthly_report: boolean;
      is_achievement: boolean;
      ref_report_categories: { code: string } | null;
      ref_responsibilities: { name_ar: string } | null;
      reporter: { full_name_ar: string } | null;
      operator: { full_name: string } | null;
      receiver: { full_name_ar: string } | null;
    };
    const rows = (entries ?? []) as unknown as Raw[];

    const ids = rows.map((r) => r.id);
    const photoMap: Record<string, string[]> = {};
    if (ids.length > 0) {
      const { data: atts } = await supabase
        .from("attachments")
        .select("entity_id, file_url")
        .eq("entity_type", "daily_report_entry")
        .eq("include_in_report", true)
        .in("entity_id", ids)
        .order("created_at", { ascending: true });
      (atts ?? []).forEach((a: { entity_id: string; file_url: string }) => {
        if (!photoMap[a.entity_id]) photoMap[a.entity_id] = [];
        photoMap[a.entity_id].push(a.file_url);
      });
    }

    rows.forEach((r) => {
      const code = r.ref_report_categories?.code ?? "unknown";
      if (counterCodes.has(code)) {
        const date = dateByReportId[r.daily_report_id];
        if (date) {
          const dayIdx = parseInt(date.slice(8, 10), 10) - 1;
          if (dayIdx >= 0 && dayIdx < daysInMonth) counterByCategoryAndDay[code][dayIdx] = r.counter_payload;
        }
        return;
      }
      if (!byCategory[code]) byCategory[code] = [];
      const mapped: MonthlyReportEntry = {
        id: r.id,
        entry_time: r.entry_time,
        description: r.monthly_report_description_override || r.description,
        location_free: withBranch(
          (r.location_point_id ? pointNameById[r.location_point_id] : null) ?? r.location_free,
          scope?.unified ? scope.siteNames[siteByReportId[r.daily_report_id]] : null,
        ),
        location_unit: r.location_unit,
        location_building: r.location_building,
        entry_status: r.entry_status,
        action_taken: r.action_taken,
        responsibilityName: r.responsibility_text ?? r.ref_responsibilities?.name_ar ?? null,
        reporterName: r.reporter_text ?? r.reporter?.full_name_ar ?? r.operator?.full_name ?? null,
        receiverName: r.receiver_text ?? r.receiver?.full_name_ar ?? null,
        hasPhoto: (photoMap[r.id] ?? []).length > 0,
        photos: photoMap[r.id] ?? [],
        counter_payload: null,
        custom_fields: r.custom_fields ?? null,
        includeInMonthlyReport: r.include_in_monthly_report,
      };
      byCategory[code].push(mapped);

      if (r.is_achievement && code !== "notable_achievements") {
        if (!byCategory["notable_achievements"]) byCategory["notable_achievements"] = [];
        byCategory["notable_achievements"].push(mapped);
      }
    });
  }

  return {
    siteName,
    siteLogoUrl: siteLogoForReport,
    year,
    month,
    daysInMonth,
    visibleDays,
    counterFieldLabels,
    logFieldsByCategory,
    sheetsForExport,
    byCategory,
    counterByCategoryAndDay,
  };
}

function withBranch(place: string | null | undefined, branch: string | null | undefined): string | null {
  if (!branch) return place ?? null;
  return place ? `${branch} — ${place}` : branch;
}

type OrderedItem =
  | { kind: "group"; display_order: number; group: ExportSheetGroup; children: ExportSheetField[] }
  | { kind: "field"; display_order: number; field: ExportSheetField };

function orderSheetItems(sheet: ExportSheet): OrderedItem[] {
  const items: OrderedItem[] = [
    ...sheet.groups.map((g) => ({
      kind: "group" as const,
      display_order: g.display_order,
      group: g,
      children: sheet.fields.filter((f) => f.group_id === g.id).sort((a, b) => a.display_order - b.display_order),
    })),
    ...sheet.fields.filter((f) => !f.group_id).map((f) => ({ kind: "field" as const, display_order: f.display_order, field: f })),
  ];
  return items.sort((a, b) => a.display_order - b.display_order);
}

function headerFg(argb: string): string {
  return LIGHT_HEADER_ARGB.has(argb) ? NAVY : WHITE;
}

function writeSysCell(cell: ExcelJS.Cell, key: string, e: MonthlyReportEntry, i: number) {
  switch (sysBinding(key)) {
    case "seq": dataCell(cell, i + 1, { fill: LIME, color: NAVY }); break;
    case "hour": dataCell(cell, e.entry_time ? new Date(e.entry_time).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : ""); break;
    case "day": dataCell(cell, e.entry_time ? new Date(e.entry_time).toLocaleDateString("ar-EG") : ""); break;
    case "zone": dataCell(cell, e.location_free ?? ""); break;
    case "building": dataCell(cell, e.location_building ?? ""); break;
    case "unit": dataCell(cell, e.location_unit ?? ""); break;
    case "description": dataCell(cell, e.description ?? ""); break;
    case "responsibility": dataCell(cell, e.responsibilityName ?? ""); break;
    case "action": dataCell(cell, e.action_taken ?? ""); break;
    case "reporter": dataCell(cell, e.reporterName ?? ""); break;
    case "receiver": dataCell(cell, e.receiverName ?? ""); break;
    case "status": dataCell(cell, e.entry_status ?? "", statusCellStyle(e.entry_status)); break;
    default: dataCell(cell, ""); break;
  }
}

async function buildStructuredLogSheet(
  workbook: ExcelJS.Workbook,
  sheet: ExportSheet,
  entries: MonthlyReportEntry[],
  siteLogoUrl: string | null,
) {
  const ws = workbook.addWorksheet(sheet.sheetName.slice(0, 31), { views: [{ rightToLeft: true }] });
  const items = orderSheetItems(sheet);

  let col = 1;
  let photoColStart = 0;
  const dataLeaves: { col: number; field: ExportSheetField }[] = [];
  const widthByCol: Record<number, number> = {};
  const widthFor = (f: ExportSheetField) =>
    SYS_COL_WIDTH[f.field_key] ?? (isSysField(f.field_key) ? undefined : CUSTOM_COL_WIDTH);

  for (const item of items) {
    if (item.kind === "group") {
      const kids = item.children;
      const span = Math.max(1, kids.length);
      const gFill = toArgb(item.group.color) ?? NAVY;
      headerCell(ws.getCell(2, col), item.group.label_ar, gFill, headerFg(gFill));
      ws.mergeCells(2, col, 2, col + span - 1);
      kids.forEach((f, k) => {
        const c = col + k;
        const fFill = toArgb(f.color) ?? NAVY;
        headerCell(ws.getCell(3, c), f.label_ar, fFill, headerFg(fFill));
        dataLeaves.push({ col: c, field: f });
        const w = widthFor(f); if (w) widthByCol[c] = w;
      });
      col += span;
    } else {
      const f = item.field;
      const fFill = toArgb(f.color) ?? NAVY;
      if (f.field_type === "photos") {
        headerCell(ws.getCell(2, col), f.label_ar, fFill, headerFg(fFill));
        ws.mergeCells(2, col, 3, col + 2);
        photoColStart = col;
        widthByCol[col] = PHOTO_SUBCOL_WIDTH;
        widthByCol[col + 1] = PHOTO_SUBCOL_WIDTH;
        widthByCol[col + 2] = PHOTO_SUBCOL_WIDTH;
        col += 3;
      } else {
        headerCell(ws.getCell(2, col), f.label_ar, fFill, headerFg(fFill));
        ws.mergeCells(2, col, 3, col);
        dataLeaves.push({ col, field: f });
        const w = widthFor(f); if (w) widthByCol[col] = w;
        col++;
      }
    }
  }
  const lastCol = Math.max(1, col - 1);

  ws.getRow(1).height = 40;
  const titleCell = ws.getCell(1, 1);
  titleCell.value = sheet.title;
  titleCell.font = { name: FONT_TITLE, size: 20, bold: true, color: { argb: TITLE_COLOR } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.mergeCells(1, 1, 1, lastCol);

  Object.entries(widthByCol).forEach(([c, w]) => { ws.getColumn(Number(c)).width = w; });

  entries.forEach((e, i) => {
    const r = 4 + i;
    for (const { col: c, field } of dataLeaves) {
      if (isSysField(field.field_key)) writeSysCell(ws.getCell(r, c), field.field_key, e, i);
      else dataCell(ws.getCell(r, c), formatCustomValue(e.custom_fields?.[field.field_key]));
    }
    if (photoColStart > 0) {
      dataCell(ws.getCell(r, photoColStart), "");
      dataCell(ws.getCell(r, photoColStart + 1), "");
      dataCell(ws.getCell(r, photoColStart + 2), "");
    }
  });

  if (photoColStart > 0) await embedPhotoThumbnails(workbook, ws, entries, photoColStart, 4);
  await addLogos(workbook, ws, siteLogoUrl);
}

async function buildCounterSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  titleText: string,
  fieldLabels: { key: string; label: string }[],
  notesColumns: string[],
  visibleDays: number,
  year: number,
  month: number,
  byDay: (Record<string, number> | null)[],
  siteLogoUrl: string | null
) {
  const ws = workbook.addWorksheet(sheetName.slice(0, 31), { views: [{ rightToLeft: true }] });

  const cols: string[] = ["م", "اليوم", ...fieldLabels.map((f) => f.label), ...notesColumns];
  const lastCol = cols.length;

  ws.getRow(1).height = 30;
  const titleCell = ws.getCell(1, 1);
  titleCell.value = titleText;
  titleCell.font = { name: FONT_TITLE, size: 16, bold: true, color: { argb: TITLE_COLOR } };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };
  ws.mergeCells(1, 1, 1, lastCol);

  cols.forEach((label, i) => { headerCell(ws.getCell(2, i + 1), label); ws.getColumn(i + 1).width = 22; });
  ws.getColumn(1).width = 8;

  for (let d = 0; d < visibleDays; d++) {
    const r = 3 + d;
    let c = 1;
    dataCell(ws.getCell(r, c), d + 1, { fill: LIME, color: NAVY }); c++;
    const dateStr = new Date(year, month - 1, d + 1).toLocaleDateString("ar-EG");
    dataCell(ws.getCell(r, c), dateStr); c++;
    const payload = byDay[d];
    fieldLabels.forEach((f) => { dataCell(ws.getCell(r, c), payload?.[f.key] ?? 0); c++; });
    notesColumns.forEach(() => { dataCell(ws.getCell(r, c), ""); c++; });
  }

  await addLogos(workbook, ws, siteLogoUrl);
}

export function dailyReportSheetSorter(a: ExportSheet, b: ExportSheet): number {
  return sheetSorter(a, b);
}
function sheetSorter(a: ExportSheet, b: ExportSheet): number {
  const ia = CANONICAL_SHEET_ORDER.indexOf(a.code);
  const ib = CANONICAL_SHEET_ORDER.indexOf(b.code);
  const ra = ia === -1 ? 999 : ia;
  const rb = ib === -1 ? 999 : ib;
  return ra - rb || (a.display_order - b.display_order) || a.code.localeCompare(b.code);
}

async function appendExportSheet(workbook: ExcelJS.Workbook, s: ExportSheet, data: MonthlyReportData) {
  if (s.section_kind === "counter") {
    await buildCounterSheet(
      workbook,
      s.sheetName,
      s.title,
      data.counterFieldLabels[s.code] ?? counterFieldsFor(s.code),
      s.config?.notesColumns ?? (s.config?.hasNotesCol ? ["تاريخ التصريح", "ملاحظات"] : []),
      data.visibleDays,
      data.year,
      data.month,
      data.counterByCategoryAndDay[s.code] ?? new Array(data.daysInMonth).fill(null),
      data.siteLogoUrl,
    );
  } else {
    await buildStructuredLogSheet(workbook, s, data.byCategory[s.code] ?? [], data.siteLogoUrl);
  }
}

export async function generateDailyReportWorkbook(data: MonthlyReportData): Promise<ExcelJS.Workbook> {
  const _XLSX = (await import("exceljs")).default;
  const workbook = new _XLSX.Workbook();
  const sheets = data.sheetsForExport.filter((s) => s.export_target === "daily_report").sort(sheetSorter);
  for (const s of sheets) await appendExportSheet(workbook, s, data);
  return workbook;
}

export { downloadWorkbook };

export async function generateCombinedDailyWorkbook(data: MonthlyReportData): Promise<ExcelJS.Workbook> {
  const _XLSX = (await import("exceljs")).default;
  const workbook = new _XLSX.Workbook();
  const sheets = data.sheetsForExport.filter((s) => s.export_target !== "none").sort(sheetSorter);
  for (const s of sheets) await appendExportSheet(workbook, s, data);
  return workbook;
}

export async function generateDailyOperationsWorkbook(data: MonthlyReportData): Promise<ExcelJS.Workbook> {
  const _XLSX = (await import("exceljs")).default;
  const workbook = new _XLSX.Workbook();
  const sheets = data.sheetsForExport.filter((s) => s.export_target !== "daily_report").sort(sheetSorter);
  for (const s of sheets) await appendExportSheet(workbook, s, data);
  return workbook;
}

export async function exportDailyReportMonthly(
  supabase: SupabaseClient,
  siteId: string,
  siteName: string,
  year: number,
  month: number
) {
  const data = await fetchMonthlyReportData(supabase, siteId, siteName, year, month);
  const workbook = await generateDailyReportWorkbook(data);
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long" });
  await downloadWorkbook(workbook, `${siteName} - Security Daily Report - ${monthLabel} ${year}.xlsx`);
}

export async function exportCombinedDailyMonthly(
  supabase: SupabaseClient,
  siteId: string,
  siteName: string,
  year: number,
  month: number
) {
  const data = await fetchMonthlyReportData(supabase, siteId, siteName, year, month);
  const workbook = await generateCombinedDailyWorkbook(data);
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long" });
  await downloadWorkbook(workbook, `${siteName} - Daily Report - ${monthLabel} ${year}.xlsx`);
}
