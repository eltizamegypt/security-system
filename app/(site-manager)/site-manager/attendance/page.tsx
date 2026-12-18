"use client";

import { useState,useEffect,useCallback,useRef } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fetchMonthlyGridData } from "@/lib/utils/fetchMonthlyGridData";
import { generateMonthlyAttendanceWorkbook,downloadWorkbook } from "@/lib/utils/monthlyAttendanceExcel";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { operationalToday,getOperationalContext } from "@/lib/utils/operationalDay";
import { useSmSelectedSite } from "@/lib/utils/smSelectedSite";
import { generateCode } from "@/lib/utils/generateCode";
import AttendanceCardVisual from "@/components/attendance/AttendanceCardVisual";
import HelpTip from "@/components/ui/HelpTip";
import { WhatsAppIcon,ExcelIcon } from "@/components/icons/BrandIcons";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import { Sun,MoonStar,Check,Clock,Mail,Download,Camera,X,CalendarDays } from "lucide-react";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import { useCapability } from "@/lib/utils/useCapabilities";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import { waitForCardLogo } from "@/lib/utils/cardLogo";
const WhatsAppCardModal = dynamic(() => import("@/components/attendance/WhatsAppCardModal"), { ssr: false });
const BulkBackfillModal = dynamic(() => import("@/components/attendance/BulkBackfillModal"), { ssr: false });
const MonthCardsExport = dynamic(() => import("@/components/attendance/MonthCardsExport"), { ssr: false });

type View = "list" | "detail";
type BfMode = "today" | "past";

type EditLine = { id: string; role: string; required: number; present: number };
type EditEquip = { id: string; name: string; contractual: number; available: number; damaged: boolean; note: string };

type AttRow = {
  id: string;
  code: string;
  site_id: string;
  shift_id: string;
  operational_date: string;
  status: string;
  submitted_by: string | null;
  approved_by: string | null;
  recorded_at: string | null;
  updated_at: string | null;
  sites: { name_ar: string } | null;
  shifts: { name: string; code: string } | null;
  logbook_photo_url: string | null;
  team_photo_urls: string[] | null;
};

type LineRow = {
  id: string;
  attendance_id: string;
  role_id: string;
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

function coveragePct(lines: LineRow[]): number {
  const req  = lines.reduce((s, l) => s + l.required_count, 0);
  const pres = lines.reduce((s, l) => s + l.present_count, 0);
  if (!req) return 0;
  return Math.round((pres / req) * 100);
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

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" });
}

function fmtTime(ts: string | null) {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
}

function shiftLabel(code: string | undefined) {
  if (code === "SHF-DAY") return "☀️ الوردية النهارية";
  if (code === "SHF-NIGHT") return "🌙 الوردية الليلية";
  return code ?? "—";
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split("T")[0];
}

function DailyAttendanceReview() {
  const supabase = createClient();
  const searchParams = useSearchParams();
  const { can: canDo } = useScreenAccess();
  const canBackfill = canDo("attendance.backfill");
  const canExportExcel = useCapability("attendance.export_excel");
  const canCardSave = useCapability("attendance.card_save");
  const canCardWhatsapp = useCapability("attendance.card_whatsapp");

  const [view,       setView]       = useState<View>("list");
  const [loading,    setLoading]    = useState(true);
  const [acting,     setActing]     = useState(false);
  const [error,      setError]      = useState("");
  const [actionError, setActionError] = useState("");
  const [noAssignment, setNoAssignment] = useState(false);

  const [records,    setRecords]    = useState<AttRow[]>([]);
  const [linesMap,   setLinesMap]   = useState<Record<string, LineRow[]>>({});

  const [selected,   setSelected]   = useState<AttRow | null>(null);
  const [detLines,   setDetLines]   = useState<LineRow[]>([]);
  const [detEquip,   setDetEquip]   = useState<EquipRow[]>([]);
  const [loadingDet, setLoadingDet] = useState(false);

  const [editModal, setEditModal]   = useState(false);
  const [editLines, setEditLines]   = useState<EditLine[]>([]);
  const [editEquip, setEditEquip]   = useState<EditEquip[]>([]);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError]   = useState("");

  const [showCard, setShowCard] = useState(false);

  const [exportingExcel, setExportingExcel] = useState(false);

  const assignedSiteIds = useRef<string[]>([]);
  const [liveToast, setLiveToast] = useState<string | null>(null);

  const [bfModal,   setBfModal]     = useState(false);
  const [bfMode,    setBfMode]      = useState<BfMode>("past");
  const [bfSite,    setBfSite]      = useState("");
  const [bfDate,    setBfDate]      = useState("");
  const [bfShift,   setBfShift]     = useState<"day"|"night">("day");
  const [bfStep,    setBfStep]      = useState<"select"|"form">("select");
  const [bfRoles,   setBfRoles]     = useState<{id:string;role:string;required:number;present:number}[]>([]);
  const [bfEquip,   setBfEquip]     = useState<{id:string;name:string;contractual:number;available:number;damaged:boolean;note:string}[]>([]);
  const [bfVerId,   setBfVerId]     = useState<string|null>(null);
  const [bfShiftId, setBfShiftId]   = useState<string|null>(null);
  const [bfLoading, setBfLoading]   = useState(false);
  const [bfSaving,  setBfSaving]    = useState(false);
  const [bfError,   setBfError]     = useState("");
  const [sites,     setSites]       = useState<{id:string;name_ar:string}[]>([]);
  const [shiftIds,  setShiftIds]    = useState<{day:string;night:string}|null>(null);
  const [bulkModal, setBulkModal]   = useState(false);
  const [viewDate,  setViewDate]    = useState(operationalToday());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [datePickerPos, setDatePickerPos] = useState<{ top: number; right: number } | null>(null);
  const dateBtnRef = useRef<HTMLButtonElement>(null);
  const datePanelRef = useRef<HTMLDivElement>(null);
  const [fabOpen,   setFabOpen]     = useState(false);

  function toggleDatePicker() {
    setShowDatePicker((v) => {
      if (!v && dateBtnRef.current) {
        const r = dateBtnRef.current.getBoundingClientRect();
        setDatePickerPos({ top: r.bottom + 6, right: window.innerWidth - r.right });
      }
      return !v;
    });
  }
  useEffect(() => {
    if (!showDatePicker) return;
    function onDown(e: MouseEvent) {
      const t = e.target as Node;
      if (dateBtnRef.current?.contains(t) || datePanelRef.current?.contains(t)) return;
      setShowDatePicker(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [showDatePicker]);

  const [todayEquipMap, setTodayEquipMap] = useState<Record<string, EquipRow[]>>({});
  const [todayActing, setTodayActing] = useState<string | null>(null);
  const [todayExporting, setTodayExporting] = useState<string | null>(null);
  const [activeShift, setActiveShift] = useState<"day" | "night">(() => getOperationalContext().shift);
  const activeCardRef = useRef<HTMLDivElement>(null);
  const [activeCardSharing, setActiveCardSharing] = useState(false);
  const [activeCardSaving, setActiveCardSaving] = useState(false);
  const [showActivePhotos, setShowActivePhotos] = useState(false);
  const [preCapturedBlob, setPreCapturedBlob] = useState<Blob | null>(null);

  const mySites = sites.filter((s) => assignedSiteIds.current.includes(s.id));
  const smSelectedSite = useSmSelectedSite();
  const urlSiteId = searchParams.get("siteId");
  const activeSiteId =
    (urlSiteId && mySites.some((s) => s.id === urlSiteId) ? urlSiteId : null) ??
    (smSelectedSite && mySites.some((s) => s.id === smSelectedSite) ? smSelectedSite : null) ??
    mySites[0]?.id ?? null;
  const activeSiteName = mySites.find((s) => s.id === activeSiteId)?.name_ar ?? "—";

  async function captureActiveCard(): Promise<Blob | null> {
    if (!activeCardRef.current) return null;
    await waitForCardLogo(activeCardRef.current);
    if (!activeCardRef.current) return null;
    const html2canvas = (await import("html2canvas-pro")).default;
    const canvas = await html2canvas(activeCardRef.current, { backgroundColor: null, scale: 2, useCORS: true });
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png", 1));
  }

  async function openNativeShare() {
    if (!activeCardRef.current) return;
    setActiveCardSharing(true);
    try {
      const blob = preCapturedBlob ?? await captureActiveCard();
      if (!blob) {
        setLiveToast("حصلت مشكلة في تجهيز الصورة");
        setTimeout(() => setLiveToast(null), 3000);
        return;
      }
      const file = new File([blob], `attendance-${Date.now()}.png`, { type: "image/png" });
      if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
          await navigator.share({ files: [file], title: "تمام" });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
      }
      downloadBlob(blob);
    } catch {
      setLiveToast("حصلت مشكلة — جرّب تاني");
      setTimeout(() => setLiveToast(null), 3000);
    } finally {
      setActiveCardSharing(false);
    }
  }

  function downloadBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function saveActiveCard() {
    if (!activeCardRef.current) return;
    setActiveCardSaving(true);
    try {
      const blob = preCapturedBlob ?? await captureActiveCard();
      if (!blob) {
        setLiveToast("حصلت مشكلة في تجهيز الصورة");
        setTimeout(() => setLiveToast(null), 3000);
        return;
      }
      downloadBlob(blob);
    } catch {
      setLiveToast("حصلت مشكلة — جرّب تاني");
      setTimeout(() => setLiveToast(null), 3000);
    } finally {
      setActiveCardSaving(false);
    }
  }

  const loadList = useCallback(async () => {
    setLoading(true);
    setError("");
    setNoAssignment(false);

    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) { setLoading(false); return; }

    const { data: mySites, error: asgErr } = await supabase.rpc("my_site_ids");
    if (asgErr) {
      setError("تعذر التعرف على المستخدم الحالي، أعد تسجيل الدخول");
      setLoading(false);
      return;
    }
    const assignments = ((mySites ?? []) as string[]).map((site_id) => ({ site_id }));

    const siteIds = (assignments ?? []).map((a) => a.site_id as string);
    assignedSiteIds.current = siteIds;

    if (siteIds.length === 0) {
      setRecords([]);
      setLinesMap({});
      setNoAssignment(true);
      setLoading(false);
      return;
    }

    const since = new Date(Date.now() - 45 * 86400000);
    const sinceStr = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, "0")}-${String(since.getDate()).padStart(2, "0")}`;
    const { data: rows, error: rowsErr } = await supabase
      .from("attendance")
      .select("id, code, site_id, shift_id, operational_date, status, submitted_by, approved_by, recorded_at, updated_at, sites(name_ar), shifts(name, code), logbook_photo_url, team_photo_urls, attendance_lines(id, attendance_id, role_id, required_count, present_count, ref_manpower_roles(name_ar, display_order))")
      .in("status", ["draft", "submitted", "approved"])
      .in("site_id", siteIds)
      .gte("operational_date", sinceStr)
      .order("operational_date", { ascending: false })
      .order("recorded_at",      { ascending: false });
    if (rowsErr) { setError(rowsErr.message); setLoading(false); return; }

    const att = (rows ?? []) as unknown as (AttRow & { attendance_lines?: LineRow[] })[];
    setRecords(att);

    const map: Record<string, LineRow[]> = {};
    sortLinesByRole(att.flatMap((r) => r.attendance_lines ?? [])).forEach((l) => {
      if (!map[l.attendance_id]) map[l.attendance_id] = [];
      map[l.attendance_id].push(l);
    });
    setLinesMap(map);

    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadList(); }, [loadList]);

  useLiveRefresh({
    name: "sm-attendance",
    tables: ["attendance"],
    accept: (_t, payload) => {
      const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as { site_id?: string } | undefined;
      return !row?.site_id || assignedSiteIds.current.includes(row.site_id);
    },
    onRefresh: () => loadList(),
  });

  useEffect(() => {
    supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar")
      .then(({ data }) => setSites((data ?? []) as {id:string;name_ar:string}[]));
    supabase.from("shifts").select("id, code").in("code", ["SHF-DAY", "SHF-NIGHT"])
      .then(({ data }) => {
        if (!data) return;
        const day   = data.find((s) => s.code === "SHF-DAY")?.id   ?? "";
        const night = data.find((s) => s.code === "SHF-NIGHT")?.id ?? "";
        setShiftIds({ day, night });
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function openDetail(row: AttRow) {
    setSelected(row);
    setDetLines(linesMap[row.id] ?? []);
    setDetEquip([]);
    setView("detail");
    setLoadingDet(true);

    const [linesRes, equipRes] = await Promise.all([
      supabase
        .from("attendance_lines")
        .select("id, attendance_id, role_id, required_count, present_count, ref_manpower_roles(name_ar, display_order)")
        .eq("attendance_id", row.id)
        .order("required_count", { ascending: false }),
      supabase
        .from("attendance_equipment")
        .select("id, attendance_id, contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)")
        .eq("attendance_id", row.id),
    ]);

    setDetLines(sortLinesByRole((linesRes.data ?? []) as unknown as LineRow[]));
    setDetEquip((equipRes.data ?? []) as unknown as EquipRow[]);
    setLoadingDet(false);
  }

  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current) return;
    if (loading || records.length === 0) return;
    const siteId = searchParams.get("siteId");
    const shift = searchParams.get("shift");
    const date = searchParams.get("date");
    if (!siteId || !shift || !date) return;
    const shiftCode = shift === "night" ? "SHF-NIGHT" : "SHF-DAY";
    const match = records.find((r) => r.site_id === siteId && r.operational_date === date && r.shifts?.code === shiftCode);
    if (!match) return;
    deepLinkHandled.current = true;
    openDetail(match);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, records, searchParams]);

  const recordDeepLinkHandled = useRef(false);
  useEffect(() => {
    if (recordDeepLinkHandled.current) return;
    if (loading) return;
    if (searchParams.get("record") !== "1") return;
    recordDeepLinkHandled.current = true;
    const qSiteId = searchParams.get("siteId");
    const qDate = searchParams.get("date");
    const qShift = searchParams.get("shift");
    openBackfill(qDate === operationalToday() ? "today" : "past");
    if (qSiteId) setBfSite(qSiteId);
    if (qDate) setBfDate(qDate);
    if (qShift === "day" || qShift === "night") setBfShift(qShift);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, searchParams]);

  async function approve() {
    if (!selected) return;
    if (selected.status === "draft") {
      setActionError("هذا السجل تم إرجاعه للتشغيل ولسه محتاج يرجع يتسجل مرة تانية من شركة التشغيل قبل الاعتماد");
      return;
    }
    setActing(true);
    setActionError("");

    const { data: { user: authUser } } = await supabase.auth.getUser();

    const { data: userRow, error: userErr } = await supabase
      .from("users")
      .select("id")
      .eq("auth_user_id", authUser?.id ?? "")
      .maybeSingle();

    if (userErr || !userRow) {
      setActionError("تعذر التعرف على المستخدم الحالي، أعد تسجيل الدخول وحاول مرة أخرى");
      setActing(false);
      return;
    }

    const { error: err } = await supabase
      .from("attendance")
      .update({ status: "approved", approved_by: userRow.id, updated_at: new Date().toISOString() })
      .eq("id", selected.id);

    if (err) {
      setActionError(err.message);
    } else {
      setSelected((prev) => prev ? { ...prev, status: "approved" } : prev);
      await loadList();
    }
    setActing(false);
  }

  async function returnToDraft() {
    if (!selected) return;
    setActing(true);
    setActionError("");
    const { error: err } = await supabase
      .from("attendance")
      .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
      .eq("id", selected.id);
    if (err) {
      setActionError(err.message);
    } else {
      setSelected((prev) => prev ? { ...prev, status: "draft" } : prev);
      await loadList();
    }
    setActing(false);
  }

  async function saveEdit() {
    if (!selected) return;
    setEditSaving(true);
    setEditError("");

    try {
      for (const l of editLines) {
        await supabase.from("attendance_lines")
          .update({ present_count: l.present })
          .eq("id", l.id);
      }
      for (const e of editEquip) {
        await supabase.from("attendance_equipment")
          .update({ available_qty: e.available, damaged_flag: e.damaged, damaged_note: e.note || null })
          .eq("id", e.id);
      }
      await supabase.from("attendance")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", selected.id);

      setEditModal(false);
      await openDetail(selected);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setEditSaving(false);
  }

  function openBackfill(mode: BfMode) {
    const single = mySites.length === 1 ? mySites[0].id : "";
    setBfMode(mode);
    setBfSite(single);
    setBfDate(mode === "today" ? operationalToday() : yesterdayStr());
    setBfShift("day");
    setBfStep("select"); setBfError("");
    setBfModal(true);
  }

  async function loadBackfillForm() {
    if (!bfSite || !bfDate || !shiftIds) { setBfError("تأكد من اختيار الموقع والتاريخ"); return; }
    const shId = bfShift === "day" ? shiftIds.day : shiftIds.night;
    setBfLoading(true); setBfError("");

    const { data: dup } = await supabase
      .from("attendance")
      .select("id")
      .eq("site_id", bfSite)
      .eq("shift_id", shId)
      .eq("operational_date", bfDate)
      .maybeSingle();
    if (dup) { setBfError("يوجد تمام مسجّل لهذا الموقع/التاريخ/الشيفت بالفعل"); setBfLoading(false); return; }

    const { data: struct } = await supabase
      .from("site_structures")
      .select("id")
      .eq("site_id", bfSite)
      .maybeSingle();
    if (!struct) { setBfError("لا يوجد هيكل تنظيمي لهذا الموقع"); setBfLoading(false); return; }

    const { data: ver } = await supabase
      .from("site_structure_versions")
      .select("id")
      .eq("site_structure_id", struct.id)
      .lte("effective_date", bfDate)
      .order("effective_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!ver) { setBfError("لا يوجد إصدار هيكل فعّال في هذا التاريخ"); setBfLoading(false); return; }

    setBfVerId(ver.id);
    setBfShiftId(shId);

    const [linesRes, equipRes] = await Promise.all([
      supabase.from("structure_lines")
        .select("id, required_count, ref_manpower_roles(id, name_ar)")
        .eq("version_id", ver.id)
        .eq("shift_id", shId)
        .order("display_order"),
      supabase.from("site_equipment")
        .select("contractual_qty, ref_equipment_types(id, name_ar)")
        .eq("site_id", bfSite)
        .eq("status", "active"),
    ]);

    type LR = { id:string; required_count:number; ref_manpower_roles:{id:string;name_ar:string}|null };
    type ER = { contractual_qty:number; ref_equipment_types:{id:string;name_ar:string}|null };

    setBfRoles(((linesRes.data ?? []) as unknown as LR[]).map((l) => ({
      id: l.ref_manpower_roles?.id ?? "",
      role: l.ref_manpower_roles?.name_ar ?? "—",
      required: l.required_count, present: 0,
    })));
    setBfEquip(((equipRes.data ?? []) as unknown as ER[]).map((e) => ({
      id: e.ref_equipment_types?.id ?? "",
      name: e.ref_equipment_types?.name_ar ?? "—",
      contractual: e.contractual_qty, available: 0, damaged: false, note: "",
    })));

    setBfStep("form");
    setBfLoading(false);
  }

  async function submitBackfill(approveNow: boolean) {
    if (!bfVerId || !bfShiftId || !bfSite) return;
    setBfSaving(true); setBfError("");
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();

      const code = await generateCode(supabase, "attendance", "ATT");

      const { data: att, error: attErr } = await supabase.from("attendance").insert({
        code, site_id: bfSite, shift_id: bfShiftId,
        structure_version_id: bfVerId,
        operational_date: bfDate,
        status: approveNow ? "approved" : "submitted",
        submitted_by: meRow?.id ?? null,
        approved_by: approveNow ? (meRow?.id ?? null) : null,
        recorded_at: new Date().toISOString(),
      }).select("id").single();
      if (attErr || !att) throw attErr;

      const validLines = bfRoles.filter((r) => r.id);
      if (validLines.length) {
        await supabase.from("attendance_lines").insert(
          validLines.map((r) => ({ attendance_id: att.id, role_id: r.id, required_count: r.required, present_count: r.present }))
        );
      }
      const validEquip = bfEquip.filter((e) => e.id);
      if (validEquip.length) {
        await supabase.from("attendance_equipment").insert(
          validEquip.map((e) => ({ attendance_id: att.id, equipment_type_id: e.id, contractual_qty: e.contractual, available_qty: e.available, damaged_flag: e.damaged, damaged_note: e.note || null }))
        );
      }
      setBfModal(false);
      await loadList();
    } catch (err) {
      setBfError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }
    setBfSaving(false);
  }

  async function exportExcelQuick() {
    if (!selected) return;
    setExportingExcel(true);
    try {
      const d = new Date(selected.operational_date);
      const shift: "day" | "night" = selected.shifts?.code === "SHF-NIGHT" ? "night" : "day";
      const grid = await fetchMonthlyGridData(selected.site_id, d.getFullYear(), d.getMonth() + 1, shift);
      if (grid) {
        const wb = await generateMonthlyAttendanceWorkbook(grid);
        await downloadWorkbook(wb, `${grid.siteName} - Attendance - ${grid.monthLabel} ${grid.year}.xlsx`);
      }
    } finally {
      setExportingExcel(false);
    }
  }

  const todayStr = viewDate;
  const todayRecords = records.filter((r) => r.operational_date === todayStr && (!activeSiteId || r.site_id === activeSiteId));
  const todayDay   = todayRecords.find((r) => r.shifts?.code === "SHF-DAY")   ?? null;
  const todayNight = todayRecords.find((r) => r.shifts?.code === "SHF-NIGHT") ?? null;

  useEffect(() => {
    const ids = [todayDay?.id, todayNight?.id].filter((x): x is string => !!x);
    if (ids.length === 0) return;
    supabase
      .from("attendance_equipment")
      .select("id, attendance_id, contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar)")
      .in("attendance_id", ids)
      .then(({ data }) => {
        const map: Record<string, EquipRow[]> = {};
        ((data ?? []) as unknown as (EquipRow & { attendance_id: string })[]).forEach((e) => {
          if (!map[e.attendance_id]) map[e.attendance_id] = [];
          map[e.attendance_id].push(e);
        });
        setTodayEquipMap(map);
      });
  }, [todayDay?.id, todayNight?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const record = activeShift === "day" ? todayDay : todayNight;
    if (!record || record.status === "draft") {
      setPreCapturedBlob(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      const blob = await captureActiveCard();
      if (!cancelled) setPreCapturedBlob(blob);
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeShift, todayDay, todayNight]);

  async function quickReturnToDraft(recordId: string) {
    setTodayActing(recordId);
    const { error: err } = await supabase.from("attendance")
      .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
      .eq("id", recordId);
    if (!err) await loadList();
    setTodayActing(null);
  }

  async function quickApprove(recordId: string) {
    const rec = records.find((r) => r.id === recordId);
    if (rec?.status === "draft") return;
    setTodayActing(recordId);
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const { data: userRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
    if (userRow) {
      await supabase.from("attendance")
        .update({ status: "approved", approved_by: userRow.id, updated_at: new Date().toISOString() })
        .eq("id", recordId);
      await loadList();
    }
    setTodayActing(null);
  }

  function buildExportData(record: AttRow | null, lines: LineRow[], equipment: EquipRow[], label: string): ExportData {
    if (!record) {
      return {
        siteId: activeSiteId,
        siteName: activeSiteName,
        shiftLabel: label, date: todayStr, code: "",
        totalRequired: 0, totalPresent: 0, coverage: 0, roles: [], equipment: [],
      };
    }
    return {
      siteId: record.site_id,
      siteName: record.sites?.name_ar ?? "—",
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

  async function exportTodayExcel(record: AttRow | null) {
    if (!record) return;
    setTodayExporting(record.id);
    try {
      const d = new Date(record.operational_date);
      const shift: "day" | "night" = record.shifts?.code === "SHF-NIGHT" ? "night" : "day";
      const grid = await fetchMonthlyGridData(record.site_id, d.getFullYear(), d.getMonth() + 1, shift);
      if (grid) {
        const wb = await generateMonthlyAttendanceWorkbook(grid);
        await downloadWorkbook(wb, `${grid.siteName} - Attendance - ${grid.monthLabel} ${grid.year}.xlsx`);
      }
    } finally {
      setTodayExporting(null);
    }
  }

  const otherRecords = records.filter((r) => r.operational_date !== todayStr);
  const pendingOthers = otherRecords.filter((r) => r.status === "submitted");

  function daysSince(dateStr: string | null) {
    if (!dateStr) return 0;
    const then = new Date(dateStr);
    then.setHours(0, 0, 0, 0);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((now.getTime() - then.getTime()) / 86400000));
  }
  function wasLateSubmission(operationalDate: string, recordedAt: string | null) {
    if (!recordedAt) return false;
    return recordedAt.slice(0, 10) !== operationalDate;
  }

  const detailModal = (view === "detail" && selected) ? (() => {
    const pct = coveragePct(detLines);
    const isApproved = selected.status === "approved";
    const isToday = selected.operational_date === operationalToday();
    const totalReq  = detLines.reduce((s, l) => s + l.required_count,  0);
    const totalPres = detLines.reduce((s, l) => s + l.present_count, 0);

    return (
      <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
        <div className="absolute inset-0 bg-black/40" onClick={() => setView("list")} />
        <div className="relative bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto shadow-xl">
          <div className="flex items-center gap-2 px-4 pt-3 pb-2">
            <button
              onClick={() => setView("list")}
              className="w-9 h-9 flex items-center justify-center text-gray-400 text-lg rounded-xl hover:bg-gray-100"
            >
              ✕
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-sm truncate">
                {selected.sites?.name_ar ?? "—"}
              </p>
              <p className="text-[11px] text-gray-400">
                {shiftLabel(selected.shifts?.code)} · {fmtDate(selected.operational_date)}
              </p>
            </div>
            <span className={`text-[11px] px-2 py-1 rounded-full font-semibold shrink-0 ${
              isApproved ? "bg-emerald-100 text-emerald-700" : selected.status === "draft" ? "bg-amber-50 text-amber-600" : "bg-amber-100 text-amber-700"
            }`}>
              {isApproved ? "معتمد" : selected.status === "draft" ? "بانتظار تصحيح شركة التشغيل" : "بانتظار الاعتماد"}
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

          <div className="px-4 pb-3">
            {actionError && (
              <div className="mb-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 flex items-start gap-2">
                <span className="text-red-500 mt-0.5 flex-shrink-0">⚠️</span>
                <p className="text-xs text-red-700 leading-relaxed">{actionError}</p>
              </div>
            )}
            <div className="flex gap-2">
              {selected.status === "draft" ? (
                <div className="flex-1 text-center py-2.5 text-xs text-amber-600 bg-amber-50 rounded-2xl">
                  بانتظار تصحيح شركة التشغيل
                </div>
              ) : !isApproved ? (
                <>
                  {isToday && (
                    <button onClick={returnToDraft} disabled={acting}
                      className="flex-1 border border-gray-200 text-gray-600 rounded-2xl py-2.5 text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
                      ↩ رجّع لشركة التشغيل
                    </button>
                  )}
                  <button onClick={approve} disabled={acting}
                    className="flex-[2] bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl py-2.5 text-sm font-bold disabled:opacity-60">
                    {acting ? "..." : "✓ اعتماد"}
                  </button>
                </>
              ) : isToday ? (
                <button onClick={returnToDraft} disabled={acting}
                  className="flex-1 border border-amber-200 text-amber-600 bg-amber-50 rounded-2xl py-2.5 text-sm font-medium hover:bg-amber-100 disabled:opacity-50">
                  {acting ? "..." : "↩ رجّع لشركة التشغيل"}
                </button>
              ) : (
                <div className="flex-1 text-center py-2.5 text-xs text-gray-400 bg-gray-50 rounded-2xl">
                  سجل قديم معتمد — أي تعديل عليه محتاج طلب من الإدارة العليا (قسم "طلبات التعديل")
                </div>
              )}
            </div>
          </div>

        <div className="px-4 pt-4 space-y-4">
          {loadingDet ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <div key={i} className="bg-white rounded-2xl h-16 animate-pulse border border-gray-100" />)}
            </div>
          ) : (
            <>
              <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3 flex justify-around text-center">
                <div>
                  <p className="text-2xl font-black text-gray-800">{totalPres}</p>
                  <p className="text-[11px] text-gray-400">القوة الموجودة</p>
                </div>
                <div className="w-px bg-gray-100" />
                <div>
                  <p className="text-2xl font-black text-gray-800">{totalReq}</p>
                  <p className="text-[11px] text-gray-400">المطلوب</p>
                </div>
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
                  <p className="px-4 py-3 text-xs font-bold text-gray-700 border-b border-gray-100">
                    القوى العاملة
                  </p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 text-[11px] text-gray-500">
                        <th className="text-right px-4 py-2 font-medium">الدور</th>
                        <th className="text-center px-3 py-2 font-medium">المطلوب</th>
                        <th className="text-center px-3 py-2 font-medium">القوة الموجودة</th>
                        <th className="text-center px-3 py-2 font-medium">العجز</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detLines.map((l) => {
                        const shortage = Math.max(0, l.required_count - l.present_count);
                        return (
                          <tr key={l.id} className="border-t border-gray-50">
                            <td className="px-4 py-3 text-gray-800 text-sm font-medium">
                              {l.ref_manpower_roles?.name_ar ?? "—"}
                            </td>
                            <td className="text-center px-3 py-3 text-gray-600">{l.required_count}</td>
                            <td className="text-center px-3 py-3 text-gray-800 font-semibold">{l.present_count}</td>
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
                  <p className="px-4 py-3 text-xs font-bold text-gray-700 border-b border-gray-100">
                    المعدات
                  </p>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-50 text-[11px] text-gray-500">
                        <th className="text-right px-4 py-2 font-medium">المعدة</th>
                        <th className="text-center px-3 py-2 font-medium">التعاقدي</th>
                        <th className="text-center px-3 py-2 font-medium">الموجود</th>
                        <th className="text-center px-3 py-2 font-medium">تالف</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detEquip.map((e) => (
                        <tr key={e.id} className="border-t border-gray-50">
                          <td className="px-4 py-3 text-gray-800 font-medium">
                            {e.ref_equipment_types?.name_ar ?? "—"}
                          </td>
                          <td className="text-center px-3 py-3 text-gray-600">{e.contractual_qty}</td>
                          <td className="text-center px-3 py-3 text-gray-800 font-semibold">{e.available_qty}</td>
                          <td className="text-center px-3 py-3">
                            {e.damaged_flag
                              ? <span className="text-red-500 font-bold text-xs">نعم</span>
                              : <span className="text-gray-300">—</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-gray-100 px-4 py-3 space-y-1.5">                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">رمز السجل</span>
                  <span className="font-mono text-gray-600">{selected.code}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400">وقت الإرسال</span>
                  <span className="text-gray-600">{fmtTime(selected.recorded_at)}</span>
                </div>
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
                        <span className="absolute top-1 left-1 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">{selected.team_photo_urls.length}/3</span>
                        <p className="text-[10px] text-gray-400 text-center mt-1">صورة الأفراد</p>
                      </a>
                    )}
                  </div>
                </div>
              )}
              {selected.status === "approved" && !loadingDet && (canExportExcel || canCardWhatsapp) && (
                <div className="flex gap-2">
                  {canExportExcel && (
                    <button
                      onClick={exportExcelQuick}
                      disabled={exportingExcel}
                      className="flex-1 border border-emerald-200 bg-emerald-50 text-emerald-700 rounded-xl py-2.5 text-xs font-semibold hover:bg-emerald-100 disabled:opacity-50 flex items-center justify-center gap-1.5">
                      <ExcelIcon size={16} /> {exportingExcel ? "..." : "تصدير Excel"}
                    </button>
                  )}
                  {canCardWhatsapp && (
                    <button
                      onClick={() => setShowCard(true)}
                      className="flex-1 rounded-xl py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 text-white"
                      style={{ background: "#25D366" }}>
                      <WhatsAppIcon size={16} /> كارت واتساب
                    </button>
                  )}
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

        {editModal && (
          <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center" dir="rtl">
            <div className="absolute inset-0 bg-black/50" onClick={() => setEditModal(false)} />
            <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
              <div className="flex items-center justify-between px-5 py-4 border-b">
                <div>
                  <h3 className="font-semibold text-gray-900">تعديل أرقام التمام</h3>
                  <p className="text-xs text-gray-400 mt-0.5">{selected.sites?.name_ar} · {shiftLabel(selected.shifts?.code)}</p>
                </div>
                <button onClick={() => setEditModal(false)} className="text-gray-400">✕</button>
              </div>
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {editError && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{editError}</p>}
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">القوى العاملة</p>
                {editLines.map((l, i) => (
                  <div key={l.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-3 py-2.5">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-800">{l.role}</p>
                      <p className="text-[11px] text-gray-400">مطلوب: {l.required}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setEditLines((p) => p.map((x, j) => j===i?{...x,present:Math.max(0,x.present-1)}:x))}
                        className="w-8 h-8 bg-white border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-100 font-bold flex items-center justify-center">-</button>
                      <span className="w-8 text-center text-lg font-black text-gray-900">{l.present}</span>
                      <button onClick={() => setEditLines((p) => p.map((x, j) => j===i?{...x,present:Math.min(x.required,x.present+1)}:x))}
                        className="w-8 h-8 bg-white border border-gray-200 rounded-lg text-gray-600 hover:bg-gray-100 font-bold flex items-center justify-center">+</button>
                    </div>
                  </div>
                ))}
                {editEquip.length > 0 && (
                  <>
                    <div className="flex items-center gap-3 pt-1">
                      <div className="flex-1 h-px bg-gray-200" />
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">المعدات</p>
                      <div className="flex-1 h-px bg-gray-200" />
                    </div>
                    {editEquip.map((e, i) => (
                      <div key={e.id} className="bg-gray-50 rounded-xl px-3 py-2.5 space-y-2">
                        <div className="flex items-center gap-3">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-800">{e.name}</p>
                            <p className="text-[11px] text-gray-400">تعاقدي: {e.contractual}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button onClick={() => setEditEquip((p) => p.map((x, j) => j===i?{...x,available:Math.max(0,x.available-1)}:x))}
                              className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">-</button>
                            <span className="w-8 text-center text-lg font-black text-gray-900">{e.available}</span>
                            <button onClick={() => setEditEquip((p) => p.map((x, j) => j===i?{...x,available:Math.min(x.contractual,x.available+1)}:x))}
                              className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">+</button>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setEditEquip((p) => p.map((x, j) => j===i?{...x,damaged:!x.damaged}:x))}
                            className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium ${e.damaged?"bg-orange-50 border-orange-200 text-orange-600":"border-gray-200 text-gray-400"}`}>
                            ⚠️ تالف
                          </button>
                          {e.damaged && (
                            <input value={e.note} onChange={(ev) => setEditEquip((p) => p.map((x, j) => j===i?{...x,note:ev.target.value}:x))}
                              placeholder="وصف التلف..." className="flex-1 text-xs border border-orange-200 bg-orange-50 rounded-xl px-3 py-1.5 focus:outline-none" />
                          )}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
              <div className="px-5 py-3 border-t bg-gray-50 flex gap-2">
                <button onClick={saveEdit} disabled={editSaving}
                  className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-700 disabled:opacity-50">
                  {editSaving?"...":"حفظ التعديل"}
                </button>
                <button onClick={() => setEditModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"><X size={16} className="text-white" strokeWidth={2.5} /></button>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    );
  })() : null;

  return (
    <div dir="rtl" className="px-4 pt-4 pb-24">
      {detailModal}

      {liveToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white text-xs px-4 py-2 rounded-full shadow-lg">
          {liveToast}
        </div>
      )}

      {bulkModal && (
        <BulkBackfillModal
          sites={mySites}
          onClose={() => setBulkModal(false)}
          onSaved={() => loadList()}
        />
      )}

      {!loading && !noAssignment && (
        <div className="mb-6">
          <div className="flex items-center justify-between gap-2 mb-3 px-1">
            <div className="flex items-center gap-2">
              {([
                { key: "day" as const,   label: "الوردية النهارية", Icon: Sun,      record: todayDay },
                { key: "night" as const, label: "الوردية الليلية",  Icon: MoonStar, record: todayNight },
              ]).map(({ key, label, Icon, record }) => {
                const active = activeShift === key;
                const isDraft = record?.status === "draft";
                const isApproved = record?.status === "approved";
                return (
                  <button key={key} onClick={() => setActiveShift(key)}
                    className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-colors ${active ? "bg-brand-900" : "bg-gray-100"}`}>
                    <Icon size={13} className={active ? "text-brand-lime" : "text-gray-400"} />
                    <span className={`text-[11px] font-bold ${active ? "text-white" : "text-gray-500"}`}>{label}</span>
                    {isApproved ? (
                      <Check size={11} className="text-emerald-500" strokeWidth={3} />
                    ) : isDraft ? (
                      <span className="text-amber-500 text-[10px]">⚠</span>
                    ) : record ? (
                      <Clock size={11} className="text-amber-500" />
                    ) : null}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-medium text-brand-900">اعتماد التمام</h2>
              <BrandDiamonds size={7} />
            </div>
          </div>

          {(() => {
            const activeRecord = activeShift === "day" ? todayDay : todayNight;
            const activeIsApproved = activeRecord?.status === "approved";
            const hasPhotos = !!activeRecord?.logbook_photo_url || (activeRecord?.team_photo_urls?.length ?? 0) > 0;
            return (
              <>
              <div className="flex items-center justify-between gap-2 mb-3 px-3 py-1.5 rounded-2xl bg-gradient-to-l from-brand-sky/45 to-brand-lime/45 backdrop-blur-md border border-white/60 shadow-sm">
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    ref={dateBtnRef}
                    type="button"
                    onClick={toggleDatePicker}
                    className="flex items-center gap-1 px-1"
                  >
                    <CalendarDays size={17} className="text-brand-900" />
                    <span className="flex flex-col items-center leading-none">
                      <span className="text-sm font-bold text-brand-900">{new Date(viewDate + "T00:00:00").getDate()}</span>
                      <span className="text-[9px] font-bold text-brand-900 whitespace-nowrap">
                        {new Date(viewDate + "T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                      </span>
                    </span>
                  </button>
                  {viewDate !== operationalToday() && (
                    <button onClick={() => setViewDate(operationalToday())} className="text-[9px] text-brand-900/70 underline shrink-0">
                      اليوم
                    </button>
                  )}
                  {showDatePicker && datePickerPos && createPortal(
                    <div
                      ref={datePanelRef}
                      style={{ position: "fixed", top: datePickerPos.top, right: datePickerPos.right, zIndex: 80 }}
                      className="bg-white rounded-xl shadow-lg border border-gray-100 p-3"
                    >
                      <MiniCalendar
                        value={viewDate}
                        max={operationalToday()}
                        onChange={(d) => { setViewDate(d); setShowDatePicker(false); }}
                      />
                    </div>,
                    document.body
                  )}
                </div>
                <div className="flex items-center justify-between flex-1 max-w-[330px]">
                  <button onClick={() => hasPhotos && setShowActivePhotos(true)}
                    disabled={!hasPhotos}
                    className="flex flex-col items-center gap-0.5 disabled:opacity-30">
                    <Camera size={20} className="text-brand-900" />
                    <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">صور</span>
                  </button>
                  {canExportExcel && (
                    <button onClick={() => activeRecord && exportTodayExcel(activeRecord)}
                      disabled={!activeIsApproved || todayExporting === activeRecord?.id}
                      className="flex flex-col items-center gap-0.5 disabled:opacity-30">
                      <ExcelIcon size={20} />
                      <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">تنزيل</span>
                    </button>
                  )}
                  <button className="flex flex-col items-center gap-0.5 opacity-90">
                    <Mail size={20} className="text-brand-900" />
                    <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">إرسال</span>
                  </button>
                  {canCardSave && (
                    <button onClick={saveActiveCard} disabled={activeCardSaving || activeCardSharing}
                      className="flex flex-col items-center gap-0.5 disabled:opacity-30">
                      <Download size={20} className="text-brand-900" />
                      <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">{activeCardSaving ? "..." : "حفظ"}</span>
                    </button>
                  )}
                  {canCardSave && activeSiteId && (
                    <MonthCardsExport siteId={activeSiteId} siteName={activeSiteName} monthDate={viewDate} />
                  )}
                  {canCardWhatsapp && (
                    <button onClick={() => activeIsApproved && openNativeShare()}
                      disabled={!activeIsApproved || activeCardSharing}
                      className="flex flex-col items-center gap-0.5 disabled:opacity-30">
                      <span className="w-5 h-5 rounded-full bg-[#25D366] flex items-center justify-center shrink-0">
                        <WhatsAppIcon size={12} color="#fff" />
                      </span>
                      <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">{activeCardSharing ? "..." : "واتساب"}</span>
                    </button>
                  )}
                  <div className="flex flex-col items-center gap-0.5">
                    <HelpTip
                      title="مراجعة واعتماد التمام — إزاي تشتغل؟"
                      items={[
                        { label: "بانتظار الاعتماد", desc: "شركة التشغيل بعتت الأرقام، وبتستنى منك اعتماد أو رجوع.", color: "amber" },
                        { label: "معتمد", desc: "خلصت المراجعة، والأرقام دخلت رسميًا في التقارير الشهرية.", color: "emerald" },
                        { label: "بانتظار تصحيح شركة التشغيل", desc: "دوست ‏\"رجّع لشركة التشغيل\" لأن رقم غلط — السجل واقف عندهم لحد ما يصححوا ويبعتوا تاني.", color: "amber" },
                        { label: "✓ اعتماد", desc: "توافق على الأرقام كما هي، وتدخل رسميًا في السجل الشهري.", color: "blue" },
                        { label: "↩ رجّع لشركة التشغيل", desc: "تستخدمها لو لقيت رقم غلط، لسه في نفس اليوم — الأرقام بترجع تتصفر وتُعاد من شركة التشغيل من جديد.", color: "gray" },
                        { label: "سجل قديم معتمد", desc: "أي تعديل عليه بعد كده محتاج طلب رسمي من الإدارة العليا — مش بيدك مباشرة.", color: "red" },
                      ]}
                    />
                    <span className="text-[10px] font-bold leading-none text-brand-900/80 whitespace-nowrap">تعليمات</span>
                  </div>
                </div>
              </div>

              {showActivePhotos && activeRecord && (
                <div className="fixed inset-0 z-[65] flex items-center justify-center px-4" style={{ background: "#0a0a0a" }}>
                  <div className="w-full max-w-md">
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-white text-xs opacity-70">
                        صور — {fmtDate(activeRecord.operational_date)} · {activeShift === "day" ? "الوردية النهارية" : "الوردية الليلية"}
                      </span>
                      <button onClick={() => setShowActivePhotos(false)} className="text-white/60 hover:text-white">
                        <X size={20} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {activeRecord.logbook_photo_url && (
                        <a href={activeRecord.logbook_photo_url} target="_blank" rel="noreferrer">
                          <div className="aspect-square rounded-xl overflow-hidden bg-white/5">
                            <img src={activeRecord.logbook_photo_url} alt="" className="w-full h-full object-cover" />
                          </div>
                          <p className="text-[10px] text-white/50 text-center mt-1">دفتر التمام</p>
                        </a>
                      )}
                      {activeRecord.team_photo_urls && activeRecord.team_photo_urls.length > 0 && (
                        <a href={activeRecord.team_photo_urls[0]} target="_blank" rel="noreferrer" className="relative">
                          <div className="aspect-square rounded-xl overflow-hidden bg-white/5">
                            <img src={activeRecord.team_photo_urls[0]} alt="" className="w-full h-full object-cover" />
                          </div>
                          <span className="absolute top-1 left-1 bg-blue-600 text-white text-[9px] px-1.5 py-0.5 rounded-full">
                            {activeRecord.team_photo_urls.length}/3
                          </span>
                          <p className="text-[10px] text-white/50 text-center mt-1">صورة الأفراد</p>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
              </>
            );
          })()}

          {(() => {
            const key = activeShift;
            const label = key === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية";
            const record = key === "day" ? todayDay : todayNight;
            const lines = record ? (linesMap[record.id] ?? []) : [];
            const equipment = record ? (todayEquipMap[record.id] ?? []) : [];
            const isDraft = record?.status === "draft";
            const exportData = buildExportData(isDraft ? null : record, lines, equipment, label);
            const showQuickActions = !!record && !isDraft && record.status !== "approved";
            return (
              <div className="relative">
                <div className="absolute -inset-1 rounded-3xl border-2 border-brand-sky-dark pointer-events-none" aria-hidden="true" />
                <div className="rounded-2xl overflow-hidden">
                  {isDraft ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-4 text-center">
                      <p className="text-sm font-bold text-amber-700 mb-1">{label} — بانتظار تصحيح شركة التشغيل</p>
                      <p className="text-xs text-amber-600">رجّعتلها لشركة التشغيل عشان تصحّح الأرقام وترجّع تبعتها</p>
                    </div>
                  ) : (
                    <>
                      <AttendanceCardVisual ref={activeCardRef} data={exportData} flushBottom={showQuickActions} />
                      {showQuickActions && record && (
                        <div className="flex">
                          <button onClick={() => quickReturnToDraft(record.id)} disabled={todayActing === record.id}
                            className="flex-1 bg-white text-gray-600 text-xs font-medium py-3 disabled:opacity-50">
                            ↩ رجّع لشركة التشغيل
                          </button>
                          <button onClick={() => quickApprove(record.id)} disabled={todayActing === record.id}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-3 disabled:opacity-50">
                            {todayActing === record.id ? "..." : `✓ اعتماد ${key === "day" ? "الوردية النهارية" : "الوردية الليلية"}`}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {!loading && !noAssignment && (
        <>
          {fabOpen && <div className="fixed inset-0 z-40" onClick={() => setFabOpen(false)} />}
          <div className="fixed bottom-24 left-4 z-50" dir="rtl">
            {fabOpen && (
              <div className="mb-2 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden w-56">
                <button onClick={() => { setFabOpen(false); openBackfill("today"); }}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 text-right">
                  🕐 تسجيل تمام اليوم
                </button>
                {canBackfill && (<><button onClick={() => { setFabOpen(false); openBackfill("past"); }}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 text-right border-t border-gray-50">
                  📅 تسجيل يوم سابق
                </button>
                <button onClick={() => { setFabOpen(false); setBulkModal(true); }}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 text-right border-t border-gray-50">
                  📊 تسجيل شهري
                </button></>)}
              </div>
            )}
            <button onClick={() => setFabOpen((o) => !o)}
              className="w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-2xl shadow-lg flex items-center justify-center transition-transform active:scale-95">
              {fabOpen ? "✕" : "+"}
            </button>
          </div>
        </>
      )}

      {!loading && pendingOthers.length > 0 && (
        <>
          <div className="flex items-center gap-2 mb-3 px-1">
            <span className="text-amber-500">⏰</span>
            <p className="text-xs font-bold text-amber-600">بانتظار اعتمادك ({pendingOthers.length})</p>
          </div>

          <div className="space-y-3">
            {pendingOthers.map((row) => {
              const lines = linesMap[row.id] ?? [];
              const pct   = coveragePct(lines);
              const pendingDays = daysSince(row.recorded_at);
              const lateSubmission = wasLateSubmission(row.operational_date, row.recorded_at);
              return (
                <button
                  key={row.id}
                  onClick={() => openDetail(row)}
                  className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3.5 text-right hover:shadow-md transition-shadow active:scale-[0.99]"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 text-sm truncate">
                        {row.sites?.name_ar ?? "—"}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span>{shiftLabel(row.shifts?.code)} · {fmtDate(row.operational_date)}</span>
                        {lateSubmission && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">⏱ يوم فات</span>
                        )}
                        {pendingDays >= 1 && (
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold ${
                            pendingDays >= 3 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                          }`}>
                            معلّق {pendingDays === 1 ? "من يوم" : `من ${pendingDays} أيام`}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                        row.status === "approved"
                          ? "bg-emerald-100 text-emerald-700"
                          : row.status === "draft"
                          ? "bg-amber-100 text-amber-600"
                          : "bg-amber-100 text-amber-700"
                      }`}>
                        {row.status === "approved" ? "معتمد" : row.status === "draft" ? "بانتظار تصحيح شركة التشغيل" : "بانتظار"}
                      </span>
                      {row.status !== "draft" && (
                        <span className={`text-lg font-black ${pctColor(pct)}`}>{pct}%</span>
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${barColor(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                  <p className="text-[10px] text-gray-400 mt-1.5 text-left">
                    {fmtTime(row.recorded_at)}
                  </p>
                </button>
              );
            })}
          </div>
        </>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 mb-3 text-xs text-red-600">
          ⚠️ {error}
        </div>
      )}

      {bfModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setBfModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col shadow-xl">

            <div className="flex items-center justify-between px-5 py-4 border-b">
              <div>
                <h3 className="font-semibold text-gray-900">
                  {bfMode === "today" ? "تسجيل تمام اليوم" : "تسجيل يوم سابق"}
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  {bfMode === "today" ? "بديل عن شركة التشغيل اليوم لو فيه مشكلة" : "لتغذية النظام ببيانات تاريخية"}
                </p>
              </div>
              <button onClick={() => setBfModal(false)} className="text-gray-400">✕</button>
            </div>

            {bfStep === "select" ? (
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {bfError && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{bfError}</p>}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">الموقع <span className="text-red-500">*</span></label>
                  {mySites.length <= 1 ? (
                    <div className="bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5 text-sm text-emerald-700 font-medium">
                      {mySites[0]?.name_ar ?? "لا يوجد موقع معيّن"}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {mySites.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => setBfSite(s.id)}
                          className={`text-sm font-medium py-3 px-2 rounded-xl border transition-colors ${
                            bfSite === s.id
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                          }`}
                        >
                          {s.name_ar}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">تاريخ التمام <span className="text-red-500">*</span></label>
                  {bfMode === "today" ? (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-700">
                      {new Date(bfDate || operationalToday()).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl border border-gray-200 p-3">
                      <MiniCalendar value={bfDate || yesterdayStr()} max={yesterdayStr()} onChange={setBfDate} />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">الوردية</label>
                  <div className="flex gap-2">
                    {(["day", "night"] as const).map((sh) => (
                      <button key={sh} onClick={() => setBfShift(sh)}
                        className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                          bfShift === sh ? "bg-emerald-600 text-white border-emerald-600" : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                        }`}>
                        {sh === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                {bfError && <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{bfError}</p>}

                <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5">
                  <p className="text-xs text-amber-700 font-medium">
                    {sites.find((s) => s.id === bfSite)?.name_ar} — {bfShift === "day" ? "الوردية النهارية" : "الوردية الليلية"} — {new Date(bfDate).toLocaleDateString("ar-EG", {day:"numeric",month:"long",year:"numeric"})}
                  </p>
                </div>

                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">القوى العاملة</p>
                {bfRoles.map((r, i) => (
                  <div key={r.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-3 py-2.5">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-800">{r.role}</p>
                      <p className="text-[11px] text-gray-400">مطلوب: {r.required}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setBfRoles((p) => p.map((x,j) => j===i?{...x,present:Math.max(0,x.present-1)}:x))}
                        className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">-</button>
                      <span className="w-8 text-center text-lg font-black">{r.present}</span>
                      <button onClick={() => setBfRoles((p) => p.map((x,j) => j===i?{...x,present:Math.min(x.required,x.present+1)}:x))}
                        className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">+</button>
                    </div>
                  </div>
                ))}

                {bfEquip.length > 0 && (
                  <>
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-px bg-gray-200"/>
                      <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">المعدات</p>
                      <div className="flex-1 h-px bg-gray-200"/>
                    </div>
                    {bfEquip.map((e, i) => (
                      <div key={e.id} className="bg-gray-50 rounded-xl px-3 py-2.5 space-y-2">
                        <div className="flex items-center gap-3">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-800">{e.name}</p>
                            <p className="text-[11px] text-gray-400">تعاقدي: {e.contractual}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button onClick={() => setBfEquip((p) => p.map((x,j) => j===i?{...x,available:Math.max(0,x.available-1)}:x))}
                              className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">-</button>
                            <span className="w-8 text-center text-lg font-black">{e.available}</span>
                            <button onClick={() => setBfEquip((p) => p.map((x,j) => j===i?{...x,available:Math.min(x.contractual,x.available+1)}:x))}
                              className="w-8 h-8 bg-white border border-gray-200 rounded-lg font-bold flex items-center justify-center">+</button>
                          </div>
                        </div>
                        <button onClick={() => setBfEquip((p) => p.map((x,j) => j===i?{...x,damaged:!x.damaged}:x))}
                          className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium ${e.damaged?"bg-orange-50 border-orange-200 text-orange-600":"border-gray-200 text-gray-400"}`}>
                          ⚠️ تالف
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            <div className="px-5 py-3 border-t bg-gray-50">
              {bfStep === "select" ? (
                <button onClick={loadBackfillForm} disabled={bfLoading || !bfSite || !bfDate}
                  className="w-full bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-700 disabled:opacity-50">
                  {bfLoading ? "..." : "تالي ←"}
                </button>
              ) : (
                <div className="flex gap-2">
                  <button onClick={() => setBfStep("select")} className="px-4 py-2.5 rounded-xl text-sm text-gray-600 border border-gray-200 hover:bg-gray-50">← رجوع</button>
                  <button onClick={() => submitBackfill(false)} disabled={bfSaving}
                    className="flex-1 border border-emerald-200 text-emerald-700 bg-emerald-50 py-2.5 rounded-xl text-sm font-medium hover:bg-emerald-100 disabled:opacity-50">
                    {bfSaving?"...":"حفظ للمراجعة"}
                  </button>
                  <button onClick={() => submitBackfill(true)} disabled={bfSaving}
                    className="flex-1 bg-emerald-600 text-white py-2.5 rounded-xl text-sm font-bold hover:bg-emerald-700 disabled:opacity-50">
                    {bfSaving?"...":"حفظ واعتماد"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default function SiteManagerAttendancePage() {
  return <DailyAttendanceReview />;
}
