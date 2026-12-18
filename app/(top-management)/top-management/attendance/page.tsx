"use client";

import { useState,useEffect,useCallback } from "react";
import dynamic from "next/dynamic";
import { X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fetchMonthlyGridData } from "@/lib/utils/fetchMonthlyGridData";
import { generateMonthlyAttendanceWorkbook,downloadWorkbook } from "@/lib/utils/monthlyAttendanceExcel";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { operationalToday,getOperationalContext } from "@/lib/utils/operationalDay";
import { generateCode } from "@/lib/utils/generateCode";
import AttendanceCardVisual from "@/components/attendance/AttendanceCardVisual";
import { WhatsAppIcon,ExcelIcon } from "@/components/icons/BrandIcons";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { PickerStatus } from "@/components/ui/PickerLoading";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
const WhatsAppCardModal = dynamic(() => import("@/components/attendance/WhatsAppCardModal"), { ssr: false });
const MonthlyGridPage = dynamic(() => import("@/components/attendance/MonthlyGridPage"), { ssr: false });

type AttStatus = "submitted" | "approved" | "draft";
type View = "overview" | "detail";

type AttRow = {
  id: string;
  code: string;
  site_id: string;
  shift_id: string;
  operational_date: string;
  status: AttStatus;
  submitted_by: string | null;
  approved_by: string | null;
  recorded_at: string | null;
  updated_at: string | null;
  sites: { name_ar: string } | null;
  shifts: { code: string; name: string } | null;
  logbook_photo_url: string | null;
  team_photo_urls: string[] | null;
};

type LineRow = {
  id: string;
  attendance_id: string;
  required_count: number;
  present_count: number;
  ref_manpower_roles: { name_ar: string; display_order: number | null } | null;
};

function sortLinesByRole(lines: LineRow[]): LineRow[] {
  return [...lines].sort((a, b) => (a.ref_manpower_roles?.display_order ?? 999) - (b.ref_manpower_roles?.display_order ?? 999));
}

type EquipRow = {
  id: string;
  attendance_id: string;
  contractual_qty: number;
  available_qty: number;
  damaged_flag: boolean;
  damaged_note: string | null;
  ref_equipment_types: { name_ar: string } | null;
};

type SiteStatus = {
  siteId: string;
  siteName: string;
  day: AttRow | null;
  night: AttRow | null;
};

function todayStr() { return new Date().toISOString().split("T")[0]; }

function coveragePct(lines: LineRow[]) {
  const req  = lines.reduce((s, l) => s + l.required_count, 0);
  const pres = lines.reduce((s, l) => s + l.present_count,  0);
  return req > 0 ? Math.round((pres / req) * 100) : 0;
}

function barColor(pct: number) {
  if (pct === 0)   return "bg-red-400";
  if (pct < 100)   return "bg-amber-400";
  return "bg-emerald-500";
}

function pctColor(pct: number) {
  if (pct === 0)   return "text-red-500";
  if (pct < 100)   return "text-amber-500";
  return "text-emerald-600";
}

function shiftLabel(code?: string) {
  if (code === "SHF-DAY")   return "☀️ الوردية النهارية";
  if (code === "SHF-NIGHT") return "🌙 الوردية الليلية";
  return code ?? "—";
}

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });
}

function fmtTime(ts: string | null) {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
}

function DailyOverview() {
  const supabase = createClient();
  const { can } = useScreenAccess();
  const isOps = can("attendance.tm_control");

  const [view,        setView]        = useState<View>("overview");
  const [filterDate,  setFilterDate]  = useState(operationalToday());
  const [loading,     setLoading]     = useState(true);
  const [records,     setRecords]     = useState<AttRow[]>([]);
  const [linesMap,    setLinesMap]    = useState<Record<string, LineRow[]>>({});
  const [allSites,    setAllSites]    = useState<{ id: string; name_ar: string }[]>([]);
  const [shiftIds,    setShiftIds]    = useState<{ day: string; night: string } | null>(null);

  const [selected,    setSelected]    = useState<AttRow | null>(null);
  const [detLines,    setDetLines]    = useState<LineRow[]>([]);
  const [detEquip,    setDetEquip]    = useState<EquipRow[]>([]);
  const [loadingDet,  setLoadingDet]  = useState(false);
  const [acting,      setActing]      = useState(false);
  const [actionError, setActionError] = useState("");
  const [showCard,    setShowCard]    = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);

  const [editReqModal,  setEditReqModal]  = useState(false);
  const [editReqReason, setEditReqReason] = useState("");
  const [editReqSaving, setEditReqSaving] = useState(false);
  const [editReqError,  setEditReqError]  = useState("");
  const [editReqSent,   setEditReqSent]   = useState(false);

  const [ovShift, setOvShift] = useState<"day" | "night">(getOperationalContext().shift);
  const [equipMap, setEquipMap] = useState<Record<string, EquipRow[]>>({});
  const [cardSite, setCardSite] = useState<string | null>(null);
  const [ovActing, setOvActing] = useState<string | null>(null);
  const [statFilter, setStatFilter] = useState<"all" | "approved" | "pending" | "missing">("all");
  const [expandedSiteId, setExpandedSiteId] = useState<string | null>(null);

  const load = useCallback(async (date: string) => {
    setLoading(true);

    const [sitesRes, shiftsRes, attRes] = await Promise.all([
      supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar"),
      supabase.from("shifts").select("id, code").in("code", ["SHF-DAY", "SHF-NIGHT"]),
      supabase
        .from("attendance")
        .select("id, code, site_id, shift_id, operational_date, status, submitted_by, approved_by, recorded_at, updated_at, sites(name_ar), shifts(code, name), logbook_photo_url, team_photo_urls")
        .eq("operational_date", date)
        .in("status", ["submitted", "approved", "draft"])
        .order("recorded_at", { ascending: false }),
    ]);

    const att = (attRes.data ?? []) as unknown as AttRow[];
    setAllSites((sitesRes.data ?? []) as { id: string; name_ar: string }[]);
    setRecords(att);

    const dayId   = shiftsRes.data?.find((s) => s.code === "SHF-DAY")?.id   ?? "";
    const nightId = shiftsRes.data?.find((s) => s.code === "SHF-NIGHT")?.id ?? "";
    setShiftIds({ day: dayId, night: nightId });

    if (att.length > 0) {
      const { data: lines } = await supabase
        .from("attendance_lines")
        .select("id, attendance_id, required_count, present_count, ref_manpower_roles(name_ar, display_order)")
        .in("attendance_id", att.map((r) => r.id));
      const map: Record<string, LineRow[]> = {};
      sortLinesByRole((lines ?? []) as unknown as LineRow[]).forEach((l) => {
        if (!map[l.attendance_id]) map[l.attendance_id] = [];
        map[l.attendance_id].push(l);
      });
      setLinesMap(map);
    } else {
      setLinesMap({});
    }

    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(filterDate); }, [filterDate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (records.length === 0) { setEquipMap({}); return; }
    supabase
      .from("attendance_equipment")
      .select("id, attendance_id, contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)")
      .in("attendance_id", records.map((r) => r.id))
      .then(({ data }) => {
        const map: Record<string, EquipRow[]> = {};
        ((data ?? []) as unknown as EquipRow[]).forEach((e) => {
          if (!map[e.attendance_id]) map[e.attendance_id] = [];
          map[e.attendance_id].push(e);
        });
        setEquipMap(map);
      });
  }, [records]); // eslint-disable-line react-hooks/exhaustive-deps

  useLiveRefresh({
    name: "tm-attendance",
    tables: ["attendance"],
    accept: (_t, payload) => {
      const row = payload.new as { operational_date?: string } | undefined;
      return !row?.operational_date || row.operational_date === filterDate;
    },
    onRefresh: () => load(filterDate),
  });

  const siteStatuses: SiteStatus[] = allSites.map((site) => {
    const siteRecs = records.filter((r) => r.site_id === site.id);
    const day   = shiftIds ? siteRecs.find((r) => r.shift_id === shiftIds.day)   ?? null : null;
    const night = shiftIds ? siteRecs.find((r) => r.shift_id === shiftIds.night) ?? null : null;
    return { siteId: site.id, siteName: site.name_ar, day, night };
  });

  const totalSites    = siteStatuses.length;

  const shiftRecordOf = (ss: SiteStatus) => (ovShift === "day" ? ss.day : ss.night);
  const shiftApproved = siteStatuses.filter((ss) => shiftRecordOf(ss)?.status === "approved").length;
  const shiftPending  = siteStatuses.filter((ss) => shiftRecordOf(ss)?.status === "submitted").length;
  const shiftMissing  = siteStatuses.filter((ss) => { const r = shiftRecordOf(ss); return !r || r.status === "draft"; }).length;

  let shiftPresent = 0, shiftRequired = 0;
  for (const ss of siteStatuses) {
    const r = shiftRecordOf(ss);
    if (!r) continue;
    for (const l of linesMap[r.id] ?? []) {
      shiftRequired += l.required_count ?? 0;
      shiftPresent  += l.present_count ?? 0;
    }
  }
  const shiftShortage = Math.max(0, shiftRequired - shiftPresent);
  const shiftCovPct   = shiftRequired > 0 ? Math.round((shiftPresent / shiftRequired) * 100) : null;

  const statusRank = (ss: SiteStatus) => {
    const r = shiftRecordOf(ss);
    if (!r || r.status === "draft") return 0;
    if (r.status === "submitted") return 1;
    return 2;
  };

  const visibleSiteStatuses = siteStatuses.filter((ss) => {
    if (statFilter === "all") return true;
    const r = shiftRecordOf(ss);
    if (statFilter === "approved") return r?.status === "approved";
    if (statFilter === "pending")  return r?.status === "submitted";
    if (statFilter === "missing")  return !r || r.status === "draft";
    return true;
  }).sort((a, b) => statusRank(a) - statusRank(b));

  async function openDetail(row: AttRow) {
    setSelected(row);
    setDetLines([]);
    setDetEquip([]);
    setActionError("");
    setView("detail");
    setLoadingDet(true);

    const [linesRes, equipRes] = await Promise.all([
      supabase
        .from("attendance_lines")
        .select("id, attendance_id, required_count, present_count, ref_manpower_roles(name_ar, display_order)")
        .eq("attendance_id", row.id),
      supabase
        .from("attendance_equipment")
        .select("id, attendance_id, contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)")
        .eq("attendance_id", row.id),
    ]);

    setDetLines(sortLinesByRole((linesRes.data ?? []) as unknown as LineRow[]));
    setDetEquip((equipRes.data ?? []) as unknown as EquipRow[]);
    setLoadingDet(false);
  }

  async function reopen() {
    if (!selected) return;
    setActing(true);
    setActionError("");
    const { error: err } = await supabase
      .from("attendance")
      .update({ status: "submitted", approved_by: null, updated_at: new Date().toISOString() })
      .eq("id", selected.id);
    if (err) { setActionError(err.message); }
    else {
      setSelected((p) => p ? { ...p, status: "submitted" } : p);
      await load(filterDate);
    }
    setActing(false);
  }

  async function override() {
    if (!selected) return;
    const note = prompt("سبب التجاوز (للتوثيق):");
    if (!note?.trim()) return;
    setActing(true);
    setActionError("");
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
    const { error: err } = await supabase
      .from("attendance")
      .update({ status: "approved", approved_by: meRow?.id ?? null, updated_at: new Date().toISOString() })
      .eq("id", selected.id);
    if (err) { setActionError(err.message); }
    else {
      setSelected((p) => p ? { ...p, status: "approved" } : p);
      await load(filterDate);
    }
    setActing(false);
  }

  async function requestEdit() {
    if (!selected || !editReqReason.trim()) { setEditReqError("اكتب سبب الطلب الأول"); return; }
    setEditReqSaving(true);
    setEditReqError("");
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
      const code = await generateCode(supabase, "attendance_edit_requests", "AER");
      const { error: err } = await supabase.from("attendance_edit_requests").insert({
        code, attendance_id: selected.id, requested_by: meRow?.id ?? null, reason: editReqReason.trim(),
      });
      if (err) { setEditReqError(err.message); setEditReqSaving(false); return; }
      setEditReqSent(true);
      setTimeout(() => { setEditReqModal(false); setEditReqReason(""); setEditReqSent(false); }, 1500);
    } catch (err) {
      setEditReqError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setEditReqSaving(false);
  }

  async function exportExcelQuick(recordOverride?: AttRow) {
    const target = recordOverride ?? selected;
    if (!target) return;
    setExportingExcel(true);
    try {
      const d = new Date(target.operational_date);
      const shift: "day" | "night" = target.shifts?.code === "SHF-NIGHT" ? "night" : "day";
      const grid = await fetchMonthlyGridData(target.site_id, d.getFullYear(), d.getMonth() + 1, shift);
      if (grid) {
        const wb = await generateMonthlyAttendanceWorkbook(grid);
        await downloadWorkbook(wb, `${grid.siteName} - Attendance - ${grid.monthLabel} ${grid.year}.xlsx`);
      }
    } finally {
      setExportingExcel(false);
    }
  }

  function buildExportDataTM(record: AttRow | null, siteName: string, label: string, siteId: string | null): ExportData {
    const lines = record ? (linesMap[record.id] ?? []) : [];
    const equipment = record ? (equipMap[record.id] ?? []) : [];
    if (!record) {
      return { siteId, siteName, shiftLabel: label, date: filterDate, code: "", totalRequired: 0, totalPresent: 0, coverage: 0, roles: [], equipment: [] };
    }
    return {
      siteId: record.site_id,
      siteName,
      shiftLabel: shiftLabel(record.shifts?.code),
      date: record.operational_date,
      code: record.code,
      approvedAt: record.status === "approved" ? record.updated_at : null,
      submittedAt: record.recorded_at,
      totalRequired: lines.reduce((s, l) => s + l.required_count, 0),
      totalPresent:  lines.reduce((s, l) => s + l.present_count, 0),
      coverage: coveragePct(lines),
      roles: lines.map((l) => ({ name: l.ref_manpower_roles?.name_ar ?? "—", required: l.required_count, present: l.present_count })),
      equipment: equipment.map((e) => ({ name: e.ref_equipment_types?.name_ar ?? "—", contractual: e.contractual_qty, available: e.available_qty, damaged: e.damaged_flag, note: e.damaged_note ?? "" })),
    };
  }

  async function reopenQuick(record: AttRow) {
    setOvActing(record.id);
    await supabase.from("attendance")
      .update({ status: "submitted", approved_by: null, updated_at: new Date().toISOString() })
      .eq("id", record.id);
    await load(filterDate);
    setOvActing(null);
  }

  if (view === "detail" && selected) {
    const pct       = coveragePct(detLines);
    const totalReq  = detLines.reduce((s, l) => s + l.required_count, 0);
    const totalPres = detLines.reduce((s, l) => s + l.present_count,  0);
    const isApproved = selected.status === "approved";

    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 pb-28">
        <div className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm">
          <div className="flex items-center gap-2 px-4 pt-3 pb-2">
            <button onClick={() => setView("overview")}
              className="w-9 h-9 flex items-center justify-center text-brand-900 text-2xl rounded-xl hover:bg-brand-50">
              ‹
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-sm truncate">{selected.sites?.name_ar ?? "—"}</p>
              <p className="text-[11px] text-gray-400">
                {shiftLabel(selected.shifts?.code)} · {fmtDate(selected.operational_date)}
              </p>
            </div>
            <span className={`text-[10px] px-2.5 py-1 rounded-full font-semibold shrink-0 ${
              isApproved ? "bg-emerald-100 text-emerald-700" : "bg-sky-100 text-sky-700"
            }`}>
              {isApproved ? "اعتمده مدير الموقع" : "رفعه المشرف · بانتظار مدير الموقع"}
            </span>
          </div>
          <div className="px-4 pb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-gray-400">التغطية</span>
              <span className={`text-sm font-black ${pctColor(pct)}`}>{pct}%</span>
            </div>
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${barColor(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
          </div>
        </div>

        <div className="px-4 pt-4 space-y-3">
          {loadingDet ? (
            [1,2,3].map((i) => <div key={i} className="bg-white rounded-2xl h-16 animate-pulse border border-gray-100" />)
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex justify-around text-center">
                <div><p className="text-2xl font-black text-gray-800">{totalPres}</p><p className="text-[11px] text-gray-400">القوة الموجودة</p></div>
                <div className="w-px bg-gray-100" />
                <div><p className="text-2xl font-black text-gray-800">{totalReq}</p><p className="text-[11px] text-gray-400">المطلوب</p></div>
                <div className="w-px bg-gray-100" />
                <div>
                  <p className={`text-2xl font-black ${totalReq - totalPres > 0 ? "text-red-500" : "text-emerald-600"}`}>
                    {Math.max(0, totalReq - totalPres)}
                  </p>
                  <p className="text-[11px] text-gray-400">العجز</p>
                </div>
              </div>

              {detLines.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <p className="px-4 py-3 text-xs font-bold text-gray-700 border-b border-gray-50">القوى العاملة</p>
                  <table className="w-full text-sm">
                    <thead><tr className="bg-gray-50 text-[11px] text-gray-500">
                      <th className="text-right px-4 py-2 font-medium">الدور</th>
                      <th className="text-center px-3 py-2 font-medium">مطلوب</th>
                      <th className="text-center px-3 py-2 font-medium">القوة الموجودة</th>
                      <th className="text-center px-3 py-2 font-medium">العجز</th>
                    </tr></thead>
                    <tbody>
                      {detLines.map((l) => {
                        const shortage = Math.max(0, l.required_count - l.present_count);
                        return (
                          <tr key={l.id} className="border-t border-gray-50">
                            <td className="px-4 py-3 text-gray-800 font-medium text-sm">{l.ref_manpower_roles?.name_ar ?? "—"}</td>
                            <td className="text-center px-3 py-3 text-gray-600">{l.required_count}</td>
                            <td className="text-center px-3 py-3 font-semibold text-gray-800">{l.present_count}</td>
                            <td className={`text-center px-3 py-3 font-bold ${shortage > 0 ? "text-red-500" : "text-emerald-600"}`}>
                              {shortage > 0 ? `-${shortage}` : "✓"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {detEquip.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <p className="px-4 py-3 text-xs font-bold text-gray-700 border-b border-gray-50">المعدات</p>
                  <table className="w-full text-sm">
                    <thead><tr className="bg-gray-50 text-[11px] text-gray-500">
                      <th className="text-right px-4 py-2 font-medium">المعدة</th>
                      <th className="text-center px-3 py-2 font-medium">تعاقدي</th>
                      <th className="text-center px-3 py-2 font-medium">الموجود</th>
                      <th className="text-center px-3 py-2 font-medium">تالف</th>
                    </tr></thead>
                    <tbody>
                      {detEquip.map((e) => (
                        <tr key={e.id} className="border-t border-gray-50">
                          <td className="px-4 py-3 text-gray-800 font-medium">{e.ref_equipment_types?.name_ar ?? "—"}</td>
                          <td className="text-center px-3 py-3 text-gray-600">{e.contractual_qty}</td>
                          <td className="text-center px-3 py-3 font-semibold text-gray-800">{e.available_qty}</td>
                          <td className="text-center px-3 py-3">
                            {e.damaged_flag
                              ? <span title={e.damaged_note ?? ""} className="text-orange-500 text-xs font-bold">⚠️</span>
                              : <span className="text-gray-300 text-xs">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 space-y-1.5 text-xs">
                <div className="flex justify-between"><span className="text-gray-400">الكود</span><span className="font-mono text-gray-600">{selected.code}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">وقت الإرسال</span><span>{fmtTime(selected.recorded_at)}</span></div>
                <div className="flex justify-between"><span className="text-gray-400">آخر تحديث</span><span>{fmtTime(selected.updated_at)}</span></div>
              </div>

              {((selected.logbook_photo_url) || (selected.team_photo_urls && selected.team_photo_urls.length > 0)) && (
                <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
                  <p className="text-sm font-bold text-gray-800 mb-3">📷 توثيق</p>
                  <div className="grid grid-cols-2 gap-3">
                    {selected.logbook_photo_url && (
                      <a href={selected.logbook_photo_url} target="_blank" rel="noreferrer">
                        <div className="aspect-square rounded-xl overflow-hidden bg-gray-50 border border-gray-100">
                          <img src={selected.logbook_photo_url} alt="" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-[10px] text-gray-400 text-center mt-1">دفتر التمام</p>
                      </a>
                    )}
                    {selected.team_photo_urls && selected.team_photo_urls.length > 0 && (
                      <a href={selected.team_photo_urls[0]} target="_blank" rel="noreferrer" className="relative">
                        <div className="aspect-square rounded-xl overflow-hidden bg-gray-50 border border-gray-100">
                          <img src={selected.team_photo_urls[0]} alt="" className="w-full h-full object-cover" />
                        </div>
                        <span className="absolute top-1 left-1 bg-purple-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">{selected.team_photo_urls.length}/3</span>
                        <p className="text-[10px] text-gray-400 text-center mt-1">صورة الأفراد</p>
                      </a>
                    )}
                  </div>
                </div>
              )}
              {!loadingDet && detLines.length > 0 && (
                <div className="flex gap-2">
                  <button
                    onClick={() => exportExcelQuick()}
                    disabled={exportingExcel}
                    className="flex-1 border border-purple-200 bg-purple-50 text-purple-700 rounded-xl py-2.5 text-xs font-semibold hover:bg-purple-100 disabled:opacity-50 flex items-center justify-center gap-1.5">
                    <ExcelIcon size={16} /> {exportingExcel ? "..." : "تصدير Excel"}
                  </button>
                  <button
                    onClick={() => setShowCard(true)}
                    className="flex-1 rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 text-white"
                    style={{ background: "#25D366" }}>
                    <WhatsAppIcon size={16} /> كارت واتساب
                  </button>
                </div>
              )}

              {showCard && selected && (
                <WhatsAppCardModal
                  data={{
                    siteId: selected.site_id,
                    siteName: selected.sites?.name_ar ?? "—",
                    shiftLabel: shiftLabel(selected.shifts?.code),
                    date: selected.operational_date,
                    code: selected.code,
                    approvedAt: selected.updated_at,
                    totalRequired: detLines.reduce((s, l) => s + l.required_count, 0),
                    totalPresent:  detLines.reduce((s, l) => s + l.present_count, 0),
                    coverage: coveragePct(detLines),
                    roles: detLines.map((l) => ({ name: l.ref_manpower_roles?.name_ar ?? "—", required: l.required_count, present: l.present_count })),
                    equipment: detEquip.map((e) => ({ name: e.ref_equipment_types?.name_ar ?? "—", contractual: e.contractual_qty, available: e.available_qty, damaged: e.damaged_flag, note: e.damaged_note ?? "" })),
                  }}
                  onClose={() => setShowCard(false)}
                />
              )}
            </>
          )}
        </div>

        <div className="fixed bottom-[34px] inset-x-0 z-30 bg-white border-t border-gray-100 px-4 pt-3 pb-4" dir="rtl">
          {isOps ? (
            <>
              {actionError && (
                <div className="mb-3 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-xs text-red-700">⚠️ {actionError}</div>
              )}
              <div className="flex gap-2">
                {isApproved ? (
                  <>
                    <button onClick={reopen} disabled={acting}
                      className="flex-1 border border-amber-200 bg-amber-50 text-amber-700 rounded-2xl py-3 text-sm font-medium hover:bg-amber-100 disabled:opacity-50">
                      {acting ? "جارٍ..." : "🔓 إعادة فتح"}
                    </button>
                    <button onClick={() => setEditReqModal(true)}
                      className="flex-1 border border-purple-200 bg-purple-50 text-purple-700 rounded-2xl py-3 text-sm font-medium hover:bg-purple-100">
                      📝 طلب تعديل
                    </button>
                  </>
                ) : (
                  <button onClick={override} disabled={acting}
                    className="flex-1 bg-brand-900 text-white rounded-2xl py-3 text-sm font-bold hover:bg-brand-700 disabled:opacity-50">
                    {acting ? "جارٍ..." : "اعتماد استثنائي"}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-gray-400 text-center mt-2">
                {isApproved ? "إعادة الفتح تعيد التمام لمدير الموقع للمراجعة · طلب التعديل يبعت لمدير الموقع ينفّذه من قسم منفصل بدون ما تتغيّر الحالة" : "الاعتماد يتم من مدير الموقع — الاستثنائي للحالات الطارئة فقط ويُسجّل في سجل التدقيق"}
              </p>
            </>
          ) : null}
        </div>

        {editReqModal && (
          <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
            <div className="absolute inset-0 bg-black/50" onClick={() => !editReqSaving && setEditReqModal(false)} />
            <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl">
              {editReqSent ? (
                <div className="px-6 py-10 text-center">
                  <p className="text-3xl mb-2">✅</p>
                  <p className="text-sm font-bold text-gray-800">اتبعت الطلب لمدير الموقع</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                    <h3 className="font-bold text-gray-900 text-sm">طلب تعديل على سجل معتمد</h3>
                    <button onClick={() => setEditReqModal(false)} className="text-gray-400">✕</button>
                  </div>
                  <div className="px-5 py-4">
                    <p className="text-xs text-gray-500 mb-3">{selected.sites?.name_ar} · {shiftLabel(selected.shifts?.code)} · {fmtDate(selected.operational_date)}</p>
                    {editReqError && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-3">{editReqError}</p>}
                    <label className="block text-xs font-medium text-gray-600 mb-1.5">سبب التعديل <span className="text-red-500">*</span></label>
                    <textarea
                      value={editReqReason}
                      onChange={(e) => setEditReqReason(e.target.value)}
                      placeholder="مثلاً: الرقم المسجّل مختلف عن الإكسيل الرسمي، محتاج تصحيح..."
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm h-24 resize-none focus:outline-none focus:ring-2 focus:ring-purple-200"
                    />
                  </div>
                  <div className="px-5 py-3 border-t border-gray-100 flex gap-2">
                    <button onClick={requestEdit} disabled={editReqSaving}
                      className="flex-1 bg-purple-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-purple-700 disabled:opacity-50">
                      {editReqSaving ? "..." : "إرسال الطلب"}
                    </button>
                    <button onClick={() => setEditReqModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"><X size={16} className="text-white" strokeWidth={2.5} /></button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50 pb-10">

      <div className="px-4 pt-2 pb-3">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-2">
          <button onClick={() => setOvShift("day")}
            className={`flex-1 py-1.5 rounded-lg text-sm font-semibold transition-colors ${ovShift==="day" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500"}`}>
            الوردية النهارية
          </button>
          <button onClick={() => setOvShift("night")}
            className={`flex-1 py-1.5 rounded-lg text-sm font-semibold transition-colors ${ovShift==="night" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500"}`}>
            الوردية الليلية
          </button>
        </div>

        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] text-emerald-600 font-medium">مباشر</span>
          </div>
          <div className="flex items-center gap-1.5">
            <PickerStatus loading={loading} />
            <input
              type="date"
              value={filterDate}
              max={todayStr()}
              onChange={(e) => setFilterDate(e.target.value)}
              className="border border-gray-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white"
              dir="ltr"
            />
            <button onClick={() => setFilterDate(operationalToday())}
              className="text-[11px] text-brand-700 hover:bg-brand-50 px-2 py-1 rounded-lg border border-brand-100 transition-colors">
              اليوم
            </button>
          </div>
        </div>

        {!loading && (
          <div className="bg-brand-900 rounded-2xl px-4 py-3 text-white flex items-center gap-3 mb-2 relative overflow-hidden">
            <span className="absolute -top-4 -left-4 w-16 h-16 border-[1.5px] border-brand-lime/10 rotate-45 rounded-xl" aria-hidden="true" />
            <div className="flex-1 relative">
              <p className="text-[9px] opacity-60">إجمالي قوة وردية {ovShift === "day" ? "النهار" : "الليل"} — جميع المواقع ({totalSites})</p>
              <p className="text-lg font-bold text-brand-lime leading-tight">
                {shiftPresent} <span className="text-[10px] text-white/55 font-normal">حاضر من {shiftRequired} مطلوب</span>
              </p>
              <p className="text-[8px] opacity-45 mt-0.5">بحسب المواقع اللي سجّلت حتى الآن ({totalSites - shiftMissing} من {totalSites})</p>
            </div>
            <div className="text-center relative">
              <p className={`text-base font-bold ${shiftShortage > 0 ? "text-amber-500" : "text-brand-lime"}`}>{shiftShortage > 0 ? `-${shiftShortage}` : "✓"}</p>
              <p className="text-[8px] opacity-55">العجز</p>
            </div>
            <div className="text-center relative">
              <p className="text-base font-bold">{shiftCovPct === null ? "—" : `${shiftCovPct}%`}</p>
              <p className="text-[8px] opacity-55">التغطية</p>
            </div>
          </div>
        )}

        {!loading && (
          <div className="grid grid-cols-4 gap-1.5">
            {([
              { key: "all" as const,      label: "الكل",    value: totalSites,    color: "bg-gray-50 text-gray-700",       ring: "ring-brand-300" },
              { label: "لم يُسجَّل", value: shiftMissing, color: "bg-red-50 text-red-600", ring: "ring-red-400", key: "missing" as const },
              { key: "pending" as const,  label: "بانتظار المدير", value: shiftPending,  color: "bg-sky-50 text-sky-700",     ring: "ring-sky-400" },
              { key: "approved" as const, label: "معتمد", value: shiftApproved, color: "bg-brand-lime-soft text-brand-lime-dark", ring: "ring-brand-lime" },
            ]).map((s) => (
              <button
                key={s.key}
                onClick={() => setStatFilter(s.key)}
                className={`rounded-xl px-1.5 py-2 text-center transition-all ${s.color} ${
                  statFilter === s.key ? `ring-2 ${s.ring}` : "opacity-70 hover:opacity-100"
                }`}
              >
                <p className="text-base font-black">{s.value}</p>
                <p className="text-[9px] font-medium mt-0.5">{s.label}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="px-4">
        {loading ? (
          <div className="space-y-2">
            {[1,2,3].map((i) => <div key={i} className="bg-white rounded-2xl h-14 animate-pulse border border-gray-100" />)}
          </div>
        ) : visibleSiteStatuses.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <p className="text-4xl mb-2">📍</p>
            <p className="text-sm">{siteStatuses.length === 0 ? "لا توجد مواقع نشطة" : "مفيش مواقع مطابقة"}</p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden divide-y divide-gray-100">
            {visibleSiteStatuses.map((ss) => {
              const record = ovShift === "day" ? ss.day : ss.night;
              const label = ovShift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية";
              const pct = record ? coveragePct(linesMap[record.id] ?? []) : 0;
              const isMissing = !record || record.status === "draft";
              const isApproved = record?.status === "approved";
              const statusLabel = isMissing ? "لم يُسجَّل" : isApproved ? "اعتمده مدير الموقع" : "رفعه المشرف";
              const statusClass = isMissing ? "text-red-600 bg-red-50" : isApproved ? "text-emerald-700 bg-emerald-50" : "text-sky-700 bg-sky-50";
              const barClass    = isMissing ? "bg-red-500" : isApproved ? "bg-brand-lime-dark" : "bg-brand-sky-dark";
              const rowLines = record ? (linesMap[record.id] ?? []) : [];
              let rowReq = 0, rowPres = 0;
              for (const l of rowLines) { rowReq += l.required_count ?? 0; rowPres += l.present_count ?? 0; }
              const rowShortage = Math.max(0, rowReq - rowPres);
              const recTime = record?.recorded_at ? fmtTime(record.recorded_at) : null;
              const isOpen = expandedSiteId === ss.siteId;
              const exportData = buildExportDataTM(record, ss.siteName, label, ss.siteId);
              return (
                <div key={ss.siteId}>
                  <button
                    onClick={() => setExpandedSiteId(isOpen ? null : ss.siteId)}
                    className="w-full flex items-center gap-2.5 px-3.5 py-3 text-right hover:bg-gray-50 transition-colors"
                  >
                    <span className={`w-[3px] h-9 rounded-full shrink-0 ${barClass}`} aria-hidden="true" />
                    <span className="flex-1 min-w-0">
                      <span className="font-semibold text-gray-900 text-sm truncate block">{ss.siteName}</span>
                      <span className="text-[9.5px] text-gray-400 block mt-0.5 truncate">
                        {isMissing
                          ? "لم يُسجَّل التمام حتى الآن"
                          : <>
                              {recTime ? `تم التسجيل الساعة ${recTime}` : "—"}
                              {rowShortage > 0
                                ? <span className="text-amber-600 font-semibold"> · ناقص {rowShortage} {rowShortage === 1 ? "فرد" : "أفراد"}</span>
                                : " · مكتمل"}
                            </>}
                      </span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span className={`text-[9px] px-2 py-0.5 rounded-full font-medium ${statusClass}`}>{statusLabel}</span>
                      {!isMissing && <span className={`text-sm font-black ${pctColor(pct)}`}>{pct}%</span>}
                      <span className={`text-gray-300 inline-block transition-transform ${isOpen ? "-rotate-90" : ""}`}>‹</span>
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3">
                      <div className="rounded-2xl overflow-hidden">
                        <AttendanceCardVisual data={exportData} />
                        {record && (
                          <div className={`bg-white border border-t-0 border-gray-100 rounded-b-2xl px-3 py-2.5 grid gap-1.5 ${record.status === "approved" && isOps ? "grid-cols-4" : "grid-cols-3"}`}>
                            <button onClick={() => openDetail(record)}
                              className="flex flex-col items-center gap-1 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50">
                              <span className="text-base leading-none">📋</span>
                              <span className="text-[10px] font-semibold">تفاصيل</span>
                            </button>
                            {record.status === "approved" && isOps && (
                              <button onClick={() => reopenQuick(record)} disabled={ovActing === record.id}
                                className="flex flex-col items-center gap-1 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 disabled:opacity-50">
                                <span className="text-base leading-none">🔓</span>
                                <span className="text-[10px] font-semibold">{ovActing === record.id ? "..." : "إعادة فتح"}</span>
                              </button>
                            )}
                            <button onClick={() => exportExcelQuick(record)} disabled={record.status !== "approved"}
                              className="flex flex-col items-center gap-1 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30">
                              <ExcelIcon size={18} />
                              <span className="text-[10px] font-semibold">Excel</span>
                            </button>
                            <button onClick={() => setCardSite(ss.siteId)} disabled={record.status !== "approved"}
                              className="flex flex-col items-center gap-1 py-2 rounded-xl text-white disabled:opacity-30"
                              style={{ background: "#25D366" }}>
                              <WhatsAppIcon size={18} />
                              <span className="text-[10px] font-semibold">واتساب</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {cardSite && (() => {
        const ss = siteStatuses.find((s) => s.siteId === cardSite);
        const record = ovShift === "day" ? ss?.day : ss?.night;
        const label = ovShift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية";
        return (
          <WhatsAppCardModal
            data={buildExportDataTM(record ?? null, ss?.siteName ?? "—", label, cardSite)}
            onClose={() => setCardSite(null)}
          />
        );
      })()}
    </div>
  );
}

export default function TopManagementAttendancePage() {
  const [subTab, setSubTab] = useState<"daily" | "monthly" | "late">("daily");

  return (
    <div>
      <div dir="rtl" className="px-4 pt-3 pb-1">
        <div className="flex gap-1 bg-gray-100 rounded-2xl p-1">
          <button
            onClick={() => setSubTab("daily")}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${
              subTab === "daily" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            يومي
          </button>
          <button
            onClick={() => setSubTab("monthly")}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${
              subTab === "monthly" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            شهري
          </button>
          <button
            onClick={() => setSubTab("late")}
            className={`flex-1 py-2 rounded-xl text-sm font-semibold transition-colors ${
              subTab === "late" ? "bg-brand-900 text-white shadow-sm" : "text-gray-500 hover:text-gray-700"
            }`}
          >
            ⏱ متأخر
          </button>
        </div>
      </div>
      {subTab === "daily" ? <DailyOverview /> : subTab === "monthly" ? <MonthlyGridPage role="tm" /> : <LateRecordsReport />}
    </div>
  );
}

type LateRow = {
  id: string;
  code: string;
  operational_date: string;
  recorded_at: string | null;
  status: AttStatus;
  sites: { name_ar: string } | null;
  shifts: { code: string } | null;
};

function daysBetween(dateStr: string | null) {
  if (!dateStr) return 0;
  const then = new Date(dateStr); then.setHours(0, 0, 0, 0);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((now.getTime() - then.getTime()) / 86400000));
}

function LateRecordsReport() {
  const supabase = createClient();
  const [rows, setRows] = useState<LateRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const since = new Date(Date.now() - 60 * 86400000).toISOString().split("T")[0];
    supabase
      .from("attendance")
      .select("id, code, operational_date, recorded_at, status, sites(name_ar), shifts(code)")
      .gte("operational_date", since)
      .in("status", ["submitted", "approved"])
      .order("recorded_at", { ascending: true })
      .then(({ data }) => {
        setRows((data ?? []) as unknown as LateRow[]);
        setLoading(false);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const lateSubmissions = rows.filter((r) => r.recorded_at && r.recorded_at.slice(0, 10) !== r.operational_date);
  const longPending = rows.filter((r) => r.status === "submitted" && daysBetween(r.recorded_at) >= 1)
    .sort((a, b) => daysBetween(b.recorded_at) - daysBetween(a.recorded_at));

  return (
    <div dir="rtl" className="px-4 pt-3 pb-10">
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => <div key={i} className="bg-white rounded-2xl h-16 animate-pulse border border-gray-100" />)}
        </div>
      ) : (
        <>
          <div className="mb-5">
            <p className="text-xs font-bold text-amber-600 mb-2">⏰ بانتظار اعتماد مدير الموقع من فترة ({longPending.length})</p>
            {longPending.length === 0 ? (
              <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-6 text-center">مفيش سجلات متأخرة في الاعتماد ✓</p>
            ) : (
              <div className="space-y-2">
                {longPending.map((r) => {
                  const days = daysBetween(r.recorded_at);
                  return (
                    <div key={r.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-gray-900 text-sm truncate">{r.sites?.name_ar ?? "—"}</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">{shiftLabel(r.shifts?.code)} · {fmtDate(r.operational_date)}</p>
                      </div>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${days >= 3 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"}`}>
                        معلّق {days === 1 ? "من يوم" : `من ${days} أيام`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-bold text-gray-500 mb-2">⏱ سجلات اتسجّلت متأخرة من شركة التشغيل ({lateSubmissions.length})</p>
            {lateSubmissions.length === 0 ? (
              <p className="text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-6 text-center">مفيش تسجيلات متأخرة ✓</p>
            ) : (
              <div className="space-y-2">
                {lateSubmissions.map((r) => (
                  <div key={r.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">{r.sites?.name_ar ?? "—"}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">{shiftLabel(r.shifts?.code)} · يوم {fmtDate(r.operational_date)}</p>
                    </div>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                      r.status === "approved" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                    }`}>
                      {r.status === "approved" ? "معتمد" : "بانتظار"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
