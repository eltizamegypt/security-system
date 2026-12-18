"use client";

import { useCallback,useEffect,useRef,useState } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { getOperationalContext } from "@/lib/utils/operationalDay";
import { Bell,Check,ChevronDown,Eye,Loader2,Plus,X } from "lucide-react";
import { PickerIcon,useDoneFlash } from "@/components/ui/PickerLoading";
import { ExcelIcon } from "@/components/icons/BrandIcons";
import MiniCalendar from "@/components/daily-events/MiniCalendar";
import AttendanceCardVisual from "@/components/attendance/AttendanceCardVisual";
import { fetchDayAttendance,fetchSiteAttendanceCard,type DayAtt } from "@/lib/utils/fetchSiteAttendanceCard";
import { fetchCombinedAttendanceCard } from "@/lib/utils/fetchCombinedAttendanceCard";
import { TinyRing } from "@/components/dashboard/TinyRing";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { useActiveOperator } from "@/components/opc/ActiveOperatorProvider";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import { roleOf } from "@/lib/auth/role";

function pctColor(pct: number | null): string {
  return pct === null ? "#666" : pct >= 85 ? "#CEDA51" : pct >= 60 ? "#F59E0B" : "#DC2626";
}
function pctTextClass(pct: number | null): string {
  return pct === null ? "text-white/30" : pct >= 85 ? "text-brand-lime" : pct >= 60 ? "text-amber-400" : "text-red-400";
}

const SiteMonthlySheet = dynamic(() => import("@/components/attendance/MonthlyGridPage"), { ssr: false });
const AttendanceReviewActionsBar = dynamic(() => import("@/components/attendance/AttendanceReviewActionsBar"), { ssr: false });
const AttendanceRaiseForm = dynamic(() => import("@/components/attendance/AttendanceRaiseForm"), { ssr: false });
const AttendanceEditForm = dynamic(() => import("@/components/attendance/AttendanceEditForm"), { ssr: false });

const UNGROUPED_KEY = "__ungrouped__";

type SiteRow = {
  id: string; name: string; required: number; present: number;
  status: "not_reported" | "needs_correction" | "reported" | "approved";
  monthlyPresent: number; monthlyFull: number;
  clientLabel: string | null;
};

async function loadSiteAttendanceRows(shiftCode: "day" | "night", date: string, siteIds: string[]): Promise<SiteRow[]> {
  if (siteIds.length === 0) return [];
  const supabase = createClient();

  const [{ data: siteRows }, { data: shifts }] = await Promise.all([
    supabase.from("sites").select("id, name_ar, client_id").in("id", siteIds),
    supabase.from("shifts").select("id, code"),
  ]);
  const scopedSiteRows = (siteRows ?? []) as { id: string; name_ar: string; client_id: string | null }[];
  const clientIds = Array.from(new Set(scopedSiteRows.map((s) => s.client_id).filter((v): v is string => !!v)));
  const { data: clientRows } = clientIds.length > 0
    ? await supabase.from("clients").select("id, name_ar, name").in("id", clientIds)
    : { data: [] as { id: string; name_ar: string | null; name: string | null }[] };
  const clientLabelMap: Record<string, string> = {};
  (clientRows ?? []).forEach((c: { id: string; name_ar: string | null; name: string | null }) => {
    clientLabelMap[c.id] = c.name_ar || c.name || "—";
  });
  const shiftId = (shifts ?? []).find((s: { code: string }) => s.code === (shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT"))?.id;

  const now = new Date();
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const monthStartDate = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthEndDate = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(lastDayOfMonth)}`;

  const { data: activeContracts } = await supabase.from("contracts").select("id, site_id").eq("status", "active").in("site_id", siteIds);
  const contractSiteMap: Record<string, string> = {};
  (activeContracts ?? []).forEach((c: { id: string; site_id: string }) => { contractSiteMap[c.id] = c.site_id; });
  const contractIds = (activeContracts ?? []).map((c: { id: string }) => c.id);

  const { data: structures } = contractIds.length > 0
    ? await supabase.from("site_structures").select("id, contract_id").in("contract_id", contractIds)
    : { data: [] as { id: string; contract_id: string }[] };
  const structureContractMap: Record<string, string> = {};
  (structures ?? []).forEach((s: { id: string; contract_id: string }) => { structureContractMap[s.id] = s.contract_id; });
  const structureIds = (structures ?? []).map((s: { id: string }) => s.id);

  const { data: versions } = structureIds.length > 0
    ? await supabase.from("site_structure_versions").select("id, site_structure_id, version_no").in("site_structure_id", structureIds)
    : { data: [] as { id: string; site_structure_id: string; version_no: number }[] };
  const latestVersionByStructure: Record<string, { id: string; version_no: number }> = {};
  (versions ?? []).forEach((v: { id: string; site_structure_id: string; version_no: number }) => {
    const cur = latestVersionByStructure[v.site_structure_id];
    if (!cur || v.version_no > cur.version_no) latestVersionByStructure[v.site_structure_id] = v;
  });
  const versionToSite: Record<string, string> = {};
  Object.entries(latestVersionByStructure).forEach(([structureId, v]) => {
    const contractId = structureContractMap[structureId];
    const siteId = contractId ? contractSiteMap[contractId] : undefined;
    if (siteId) versionToSite[v.id] = siteId;
  });
  const latestVersionIds = Object.values(latestVersionByStructure).map((v) => v.id);

  const [{ data: structLines }, { data: att }, { data: monthlyPresentRows }] = await Promise.all([
    latestVersionIds.length > 0
      ? supabase.from("structure_lines").select("version_id, required_count").in("version_id", latestVersionIds)
      : Promise.resolve({ data: [] as { version_id: string; required_count: number }[] }),
    shiftId
      ? supabase.from("attendance").select("site_id, status, attendance_lines(required_count, present_count)")
          .eq("operational_date", date).eq("shift_id", shiftId).in("site_id", siteIds)
      : Promise.resolve({ data: [] as never[] }),
    supabase.from("attendance").select("site_id, attendance_lines(present_count)")
      .eq("status", "approved").in("site_id", siteIds)
      .gte("operational_date", monthStartDate).lte("operational_date", monthEndDate),
  ]);

  const monthlyRequiredBySite: Record<string, number> = {};
  (structLines ?? []).forEach((l: { version_id: string; required_count: number }) => {
    const siteId = versionToSite[l.version_id];
    if (!siteId) return;
    monthlyRequiredBySite[siteId] = (monthlyRequiredBySite[siteId] ?? 0) + (l.required_count ?? 0);
  });

  const monthlyPresentBySite: Record<string, number> = {};
  ((monthlyPresentRows ?? []) as unknown as { site_id: string; attendance_lines: { present_count: number }[] | null }[]).forEach((r) => {
    const sum = (r.attendance_lines ?? []).reduce((s, l) => s + (l.present_count ?? 0), 0);
    monthlyPresentBySite[r.site_id] = (monthlyPresentBySite[r.site_id] ?? 0) + sum;
  });

  const attRows = (att ?? []) as unknown as {
    site_id: string; status: string; attendance_lines: { required_count: number; present_count: number }[] | null;
  }[];

  return scopedSiteRows.map((s) => {
    const row = attRows.find((a) => a.site_id === s.id);
    let required = 0, present = 0;
    for (const l of row?.attendance_lines ?? []) { required += l.required_count ?? 0; present += l.present_count ?? 0; }
    const status: SiteRow["status"] =
      !row ? "not_reported" : row.status === "approved" ? "approved" : row.status === "draft" ? "needs_correction" : "reported";
    return {
      id: s.id, name: s.name_ar, required, present, status,
      clientLabel: s.client_id ? (clientLabelMap[s.client_id] ?? null) : null,
      monthlyPresent: monthlyPresentBySite[s.id] ?? 0,
      monthlyFull: (monthlyRequiredBySite[s.id] ?? 0) * lastDayOfMonth,
    };
  });
}

type PendingRow = {
  kind: "approve" | "missing";
  attId?: string;
  siteId: string; siteName: string; date: string; shift: "day" | "night";
};

export default function SiteAttendanceCards({ siteScope }: { siteScope: string[] }) {
  const { shift, date } = getOperationalContext();
  const { has: hasCap } = useCapabilities();
  const { operatorId: activeOperatorId } = useActiveOperator();
  const [myRole, setMyRole] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (alive) setMyRole(roleOf(user) ?? null);
    })();
    return () => { alive = false; };
  }, []);
  const canEditApproved = useCallback(
    (siteId: string) => myRole === "developer" || myRole === "site_manager" || hasCap("attendance.edit_approved", siteId),
    [myRole, hasCap]
  );
  const canApprove = useCallback(
    (siteId: string) => myRole === "developer" || myRole === "site_manager" || hasCap("attendance.approve", siteId),
    [myRole, hasCap]
  );
  const [sites, setSites] = useState<SiteRow[] | null>(null);
  const [attViewDate, setAttViewDate] = useState(date);
  const [viewShift, setViewShift] = useState<"day" | "night">(shift);
  const [dayAtt, setDayAtt] = useState<DayAtt | null>(null);
  const [preview, setPreview] = useState<{
    siteId: string; date: string; shift: "day" | "night"; card: ExportData | null;
    attId?: string | null; attStatus?: string | null;
    logbookPhotoUrl?: string | null; teamPhotoUrls?: string[] | null;
  } | null>(null);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const [approving, setApproving] = useState(false);
  const [quickActing, setQuickActing] = useState<{ siteId: string; approve: boolean } | null>(null);
  const [previewActingApprove, setPreviewActingApprove] = useState<boolean | null>(null);
  const [pendingActingId, setPendingActingId] = useState<string | null>(null);
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const toggleGroup = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);
  const [excelSite, setExcelSite] = useState<{ id: string; name: string } | null>(null);
  const [datePickerPos, setDatePickerPos] = useState<{ top: number; left: number } | null>(null);
  const dateBtnRef = useRef<HTMLButtonElement>(null);
  const [pendingList, setPendingList] = useState<PendingRow[]>([]);
  const [showPendingList, setShowPendingList] = useState(false);
  const [showSitePicker, setShowSitePicker] = useState(false);
  const [raiseFormTarget, setRaiseFormTarget] = useState<{ siteId: string; siteName: string; date: string; shift: "day" | "night" } | null>(null);
  const [editTarget, setEditTarget] = useState<{ attId: string; siteId: string; siteName: string; date: string; shift: "day" | "night" } | null>(null);

  function openDatePicker() {
    const rect = dateBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 240;
    setDatePickerPos({ top: rect.bottom + 8, left: Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8) });
  }

  const isOverride = attViewDate !== date || viewShift !== shift;

  const scopeKey = siteScope.join(",");
  const reload = useCallback(() => {
    if (siteScope.length === 0) { setSites([]); return Promise.resolve(); }
    return loadSiteAttendanceRows(shift, date, siteScope).then(setSites);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift, date, scopeKey]);

  const loadPending = useCallback(async () => {
    if (siteScope.length === 0) { setPendingList([]); return; }
    const supabase = createClient();
    const ctx = getOperationalContext();

    const [subRes, siteNamesRes] = await Promise.all([
      supabase.from("attendance")
        .select("id, site_id, operational_date, shifts(code), sites(name_ar)")
        .in("site_id", siteScope).eq("status", "submitted")
        .order("operational_date", { ascending: true }).limit(50),
      supabase.from("sites").select("id, name_ar").in("id", siteScope),
    ]);

    type SubRow = { id: string; site_id: string; operational_date: string; shifts: { code: string } | null; sites: { name_ar: string } | null };
    const approveRows: PendingRow[] = ((subRes.data ?? []) as unknown as SubRow[]).map((r) => ({
      kind: "approve", attId: r.id, siteId: r.site_id, siteName: r.sites?.name_ar ?? "—", date: r.operational_date,
      shift: r.shifts?.code === "SHF-NIGHT" ? "night" : "day",
    }));

    const siteNames: Record<string, string> = {};
    (siteNamesRes.data ?? []).forEach((s: { id: string; name_ar: string }) => { siteNames[s.id] = s.name_ar; });

    const now = new Date();
    const y = now.getFullYear(), m = now.getMonth() + 1;
    const monthStart = `${y}-${String(m).padStart(2, "0")}-01`;

    const { data: existRows } = await supabase.from("attendance")
      .select("site_id, operational_date, shifts(code)")
      .in("site_id", siteScope).gte("operational_date", monthStart).lte("operational_date", ctx.date);
    type ExistRow = { site_id: string; operational_date: string; shifts: { code: string } | null };
    const existSet = new Set(
      ((existRows ?? []) as unknown as ExistRow[]).map((r) => `${r.site_id}|${r.operational_date}|${r.shifts?.code === "SHF-NIGHT" ? "night" : "day"}`)
    );

    const missingRows: PendingRow[] = [];
    for (const siteId of siteScope) {
      const siteName = siteNames[siteId] ?? "—";
      for (let d = 1; d <= 31; d++) {
        const dateStr = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        if (dateStr > ctx.date) break;
        const nightDue = dateStr < ctx.date || (dateStr === ctx.date && ctx.shift === "night");
        if (!existSet.has(`${siteId}|${dateStr}|day`)) missingRows.push({ kind: "missing", siteId, siteName, date: dateStr, shift: "day" });
        if (nightDue && !existSet.has(`${siteId}|${dateStr}|night`)) missingRows.push({ kind: "missing", siteId, siteName, date: dateStr, shift: "night" });
      }
    }

    setPendingList([...approveRows, ...missingRows].sort((a, b) => a.date.localeCompare(b.date)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  useEffect(() => { reload(); loadPending(); }, [reload, loadPending]);
  useLiveRefresh({
    name: "site-attendance-cards",
    tables: ["attendance"],
    debounceMs: 900,
    onRefresh: () => Promise.all([reload(), loadPending()]),
  });

  const [dayLoading, setDayLoading] = useState(false);
  const dayDone = useDoneFlash(dayLoading);
  useEffect(() => {
    if (!sites || !isOverride) { setDayAtt(null); setDayLoading(false); return; }
    let cancelled = false;
    setDayLoading(true);
    fetchDayAttendance(sites.map((s) => s.id), attViewDate, viewShift)
      .then((m) => { if (!cancelled) setDayAtt(m); })
      .finally(() => { if (!cancelled) setDayLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attViewDate, viewShift, isOverride, sites]);

  function resetView() {
    setAttViewDate(date);
    setViewShift(shift);
  }

  function openPreview(siteId: string, siteName: string, d: string = attViewDate, sh: "day" | "night" = viewShift) {
    setPreview({ siteId, date: d, shift: sh, card: null });
    fetchSiteAttendanceCard(siteId, siteName, sh, d).then((r) =>
      setPreview({
        siteId, date: d, shift: sh, card: r.card, attId: r.attId, attStatus: r.attStatus,
        logbookPhotoUrl: r.logbookPhotoUrl, teamPhotoUrls: r.teamPhotoUrls,
      }));
  }

  function openGroupPreview(groupKey: string, groupLabel: string, groupSiteIds: string[]) {
    setPreview({ siteId: groupKey, date: attViewDate, shift: viewShift, card: null });
    fetchCombinedAttendanceCard(groupLabel, groupSiteIds, viewShift, attViewDate).then((r) =>
      setPreview({ siteId: groupKey, date: attViewDate, shift: viewShift, card: r.card, attId: null, attStatus: null }));
  }

  async function setAttendanceStatus(attId: string, approve: boolean) {
    setApproving(true);
    const supabase = createClient();
    if (approve) {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      await supabase.from("attendance")
        .update({ status: "approved", approved_by: me?.id ?? null, updated_at: new Date().toISOString() })
        .eq("id", attId);
    } else {
      await supabase.from("attendance")
        .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
        .eq("id", attId);
    }
    setApproving(false);
    reload();
    loadPending();
  }

  async function approveFromPreview(approve: boolean) {
    if (!preview?.attId || approving) return;
    setPreviewActingApprove(approve);
    try {
      await setAttendanceStatus(preview.attId, approve);
      setPreview(null);
    } finally {
      setPreviewActingApprove(null);
    }
  }

  async function quickApproveSite(siteId: string, siteName: string, approve: boolean) {
    setQuickActing({ siteId, approve });
    try {
      const r = await fetchSiteAttendanceCard(siteId, siteName, viewShift, attViewDate);
      if (!r.attId) return;
      if (approve && r.attStatus !== "submitted") return;
      await setAttendanceStatus(r.attId, approve);
    } finally {
      setQuickActing(null);
    }
  }

  if (!sites) {
    return <div className="rounded-2xl bg-brand-900 h-40 animate-pulse" />;
  }
  if (sites.length === 0) return null;

  function openRaiseForm() {
    if (siteScope.length === 1) {
      const s = sites?.find((x) => x.id === siteScope[0]);
      setRaiseFormTarget({ siteId: siteScope[0], siteName: s?.name ?? "", date: attViewDate, shift: viewShift });
    } else {
      setShowSitePicker(true);
    }
  }

  const clientGroups = new Map<string, SiteRow[]>();
  for (const s of sites) {
    const key = s.clientLabel ?? UNGROUPED_KEY;
    const arr = clientGroups.get(key);
    if (arr) arr.push(s); else clientGroups.set(key, [s]);
  }

  function renderSiteCard(s: SiteRow) {
    const dv = dayAtt?.[s.id];
    const sPresent = dv ? dv.present : s.present;
    const sRequired = dv ? dv.required : s.required;
    const sStatus = dv ? dv.status : s.status;
    const monthlyPct = s.monthlyFull > 0 ? Math.round((s.monthlyPresent / s.monthlyFull) * 100) : null;
    const monthlyColor = pctColor(monthlyPct);
    const monthlyTextClass = pctTextClass(monthlyPct);
    const todayPct = sRequired > 0 ? Math.round((sPresent / sRequired) * 100) : null;
    const todayColor = pctColor(todayPct);
    const todayTextClass = pctTextClass(todayPct);
    const statusColor = sStatus === "approved" ? "#CEDA51" : sStatus === "reported" ? "#F59E0B" : sStatus === "needs_correction" ? "#DC2626" : null;
    const statusLabel = sStatus === "approved" ? "Approved" : sStatus === "reported" ? "Submitted" : sStatus === "needs_correction" ? "Needs correction" : "Not reported";
    return (
      <div key={s.id} className="relative rounded-2xl bg-white/[0.05] overflow-hidden">
        {statusColor && (
          <div
            className="absolute inset-y-0 right-0 w-2/5 pointer-events-none"
            style={{ background: `linear-gradient(to left, ${statusColor}22, transparent)` }}
          />
        )}
        <div className="relative p-3">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <span className="block text-[13px] font-extrabold text-white truncate">{s.name}</span>
              <span className="block text-[8.5px] font-bold uppercase tracking-wide mt-0.5" style={{ color: statusColor ?? "rgba(255,255,255,0.3)" }}>
                {statusLabel}
              </span>
            </div>
            {todayPct !== null && (
              <div className="flex flex-col items-end shrink-0">
                <span className="text-[8px] font-medium text-white/40 leading-none mb-0.5">today</span>
                <div className="flex items-center gap-1">
                  <TinyRing pct={todayPct} color={todayColor} />
                  <span className={`text-[12px] font-extrabold ${todayTextClass}`}>{todayPct}%</span>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-white/[0.06]">
            <div className="flex items-center gap-1.5 min-w-0">
              <TinyRing pct={monthlyPct} color={monthlyColor} />
              <span className="text-[9.5px] font-medium text-white/45 truncate">
                {s.monthlyFull > 0 ? `${s.monthlyPresent}/${s.monthlyFull} shifts` : "Not started"}
              </span>
              {monthlyPct !== null && <span className={`text-[9.5px] font-extrabold ${monthlyTextClass}`}>{monthlyPct}%</span>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExcelSite({ id: s.id, name: s.name })}
                aria-label={`Monthly sheet ${s.name}`}
                className="flex items-center justify-center active:scale-90 transition-transform shrink-0"
              >
                <ExcelIcon size={24} />
              </button>
              <button
                type="button"
                onClick={() => openPreview(s.id, s.name)}
                aria-label={`View card ${s.name}`}
                className={`w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0 ${
                  sStatus === "reported" ? "animate-pulse ring-2 ring-brand-lime/70" : ""
                }`}
              >
                <Eye size={14} />
              </button>
            </div>
          </div>
        </div>
        {sStatus === "reported" && canApprove(s.id) && (
          <div className="flex">
            <button
              type="button"
              onClick={() => quickApproveSite(s.id, s.name, true)}
              disabled={quickActing !== null}
              className="flex-1 bg-emerald-600/90 hover:bg-emerald-600 text-white text-[10px] font-bold py-1.5 active:scale-[0.98] transition-transform disabled:opacity-60 flex items-center justify-center gap-1"
            >
              {quickActing?.siteId === s.id && quickActing.approve
                ? <><Loader2 size={11} className="animate-spin" /> جارٍ الاعتماد...</>
                : "اعتماد"}
            </button>
            <button
              type="button"
              onClick={() => quickApproveSite(s.id, s.name, false)}
              disabled={quickActing !== null}
              className="flex-1 bg-white/10 hover:bg-white/15 text-white/80 text-[10px] font-bold py-1.5 active:scale-[0.98] transition-transform disabled:opacity-60 flex items-center justify-center gap-1"
            >
              {quickActing?.siteId === s.id && quickActing.approve === false
                ? <><Loader2 size={11} className="animate-spin" /> جارٍ الرجوع...</>
                : "رجوع"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-brand-900 overflow-hidden">
      <div dir="ltr" className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
        <div className="flex items-center gap-1.5 shrink-0">
          <h2 className="text-[19px] font-extrabold text-white">Attendance</h2>
          <button
            type="button"
            onClick={() => pendingList.length > 0 && setShowPendingList(true)}
            aria-label="التمام المعلّق"
            className="relative w-6 h-6 rounded-full bg-white/10 text-white flex items-center justify-center active:scale-90 disabled:opacity-40"
            disabled={pendingList.length === 0}
          >
            <Bell size={13} />
            {pendingList.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-[3px] rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center leading-none">
                {pendingList.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={openRaiseForm}
            aria-label="تسجيل تمام"
            title="تسجيل تمام"
            className="w-6 h-6 rounded-full bg-brand-lime text-brand-900 flex items-center justify-center active:scale-90 transition-transform"
          >
            <Plus size={13} strokeWidth={3} />
          </button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            ref={dateBtnRef}
            type="button"
            onClick={openDatePicker}
            aria-label="اختر تاريخ التمام"
            className={`flex items-center justify-center gap-1 px-2 h-6 rounded-lg text-[10.5px] font-extrabold whitespace-nowrap active:scale-95 transition-transform ${
              attViewDate === date ? "bg-white text-brand-900" : "bg-brand-lime text-brand-900"
            }`}
          >
            <PickerIcon loading={dayLoading} done={dayDone} size={10} />
            {new Date(attViewDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
          </button>
          {isOverride && (
            <button
              type="button"
              onClick={resetView}
              aria-label="رجوع للنهاردة"
              className="text-[10px] font-bold w-6 h-6 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0 active:scale-90"
            >
              <X size={12} strokeWidth={3} />
            </button>
          )}
        </div>
      </div>
      <p dir="ltr" className="px-4 -mt-1.5 pb-2 text-[8.5px] text-white/35 text-right">
        اضغط لاختيار تاريخ آخر
      </p>

      <div dir="ltr" className="px-4 pb-3">
        <div className="inline-flex items-stretch gap-1 bg-white/10 rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => setViewShift("day")}
            className={`rounded-md text-[10.5px] font-bold px-3 py-1 transition-colors ${
              viewShift === "day" ? "bg-brand-lime text-brand-900" : "text-white/60"
            }`}
          >
            Day shift
          </button>
          <button
            type="button"
            onClick={() => setViewShift("night")}
            className={`rounded-md text-[10.5px] font-bold px-3 py-1 transition-colors ${
              viewShift === "night" ? "bg-brand-lime text-brand-900" : "text-white/60"
            }`}
          >
            Night shift
          </button>
        </div>
      </div>

      <div dir="ltr" className="px-3 pb-3 space-y-2">
        {Array.from(clientGroups.entries()).map(([groupKey, groupSites]) => {
            if (groupSites.length === 1) return renderSiteCard(groupSites[0]);

            const isOpen = openGroups.has(groupKey);
            const label = groupKey === UNGROUPED_KEY ? "بدون عميل" : groupKey;
            const todayNums = groupSites.map((s) => {
              const dv = dayAtt?.[s.id];
              return { present: dv ? dv.present : s.present, required: dv ? dv.required : s.required, status: dv ? dv.status : s.status };
            });
            const groupReq = todayNums.reduce((sum, n) => sum + n.required, 0);
            const groupPres = todayNums.reduce((sum, n) => sum + n.present, 0);
            const groupTodayPct = groupReq > 0 ? Math.round((groupPres / groupReq) * 100) : null;
            const needsAttention = todayNums.filter((n) => n.status !== "approved").length;
            const groupMonthlyPresent = groupSites.reduce((sum, s) => sum + s.monthlyPresent, 0);
            const groupMonthlyFull = groupSites.reduce((sum, s) => sum + s.monthlyFull, 0);
            const groupMonthlyPct = groupMonthlyFull > 0 ? Math.round((groupMonthlyPresent / groupMonthlyFull) * 100) : null;
            return (
              <div key={groupKey} className="rounded-2xl bg-white/[0.05] overflow-hidden">
                <div className="relative p-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[13px] font-extrabold text-white truncate">{label}</span>
                      <span className="flex items-center gap-1 mt-0.5">
                        <span className="text-[8.5px] font-bold uppercase tracking-wide text-white/40">{groupSites.length} sites combined</span>
                        {needsAttention > 0 && (
                          <span className="min-w-[14px] h-[14px] px-1 rounded-full bg-amber-500 text-brand-900 text-[8.5px] font-extrabold flex items-center justify-center leading-none shrink-0">
                            {needsAttention}
                          </span>
                        )}
                      </span>
                    </div>
                    {groupTodayPct !== null && (
                      <div className="flex flex-col items-end shrink-0">
                        <span className="text-[8px] font-medium text-white/40 leading-none mb-0.5">today</span>
                        <div className="flex items-center gap-1">
                          <TinyRing pct={groupTodayPct} color={pctColor(groupTodayPct)} />
                          <span className={`text-[12px] font-extrabold ${pctTextClass(groupTodayPct)}`}>{groupTodayPct}%</span>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <TinyRing pct={groupMonthlyPct} color={pctColor(groupMonthlyPct)} />
                      <span className="text-[9.5px] font-medium text-white/45 truncate">
                        {groupMonthlyFull > 0 ? `${groupMonthlyPresent}/${groupMonthlyFull} shifts` : "Not started"}
                      </span>
                      {groupMonthlyPct !== null && <span className={`text-[9.5px] font-extrabold ${pctTextClass(groupMonthlyPct)}`}>{groupMonthlyPct}%</span>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openGroupPreview(groupKey, label, groupSites.map((s) => s.id))}
                        aria-label={`Combined card ${label}`}
                        className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupKey)}
                        aria-label={isOpen ? "قفل تفاصيل المواقع" : "تفاصيل كل موقع لوحده"}
                        className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center active:scale-90 transition-all shrink-0"
                      >
                        <ChevronDown size={14} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                    </div>
                  </div>
                </div>
                {isOpen && <div className="px-2 pb-2 space-y-2 border-t border-white/[0.06] pt-2">{groupSites.map((s) => renderSiteCard(s))}</div>}
              </div>
            );
        })}
      </div>

      {preview && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-5" onClick={() => setPreview(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-[340px] max-h-[90vh] flex flex-col rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-start mb-2 shrink-0">
              <button
                onClick={() => setPreview(null)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg hover:bg-red-700 transition-colors"
              >
                <X size={16} strokeWidth={3} />
              </button>
            </div>
            <div className="overflow-y-auto rounded-2xl">
            {preview.card && (
              <div
                className="rounded-2xl px-3 py-2.5 mb-2"
                style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)" }}
              >
                <AttendanceReviewActionsBar
                  data={preview.card}
                  cardRef={previewCardRef}
                  siteId={preview.siteId}
                  operationalDate={preview.date}
                  shift={preview.shift}
                  isApproved={preview.attStatus === "approved"}
                  logbookPhotoUrl={preview.logbookPhotoUrl}
                  teamPhotoUrls={preview.teamPhotoUrls}
                />
              </div>
            )}
            {preview.card ? (
              <AttendanceCardVisual ref={previewCardRef} data={preview.card} />
            ) : (
              <div className="bg-brand-900 rounded-2xl h-64 flex items-center justify-center animate-pulse">
                <span className="text-white/40 text-[12px]">جاري التحميل…</span>
              </div>
            )}
            {preview.attStatus === "submitted" && canApprove(preview.siteId) && (
              <div className="mt-2 flex gap-2" dir="rtl">
                <button
                  onClick={() => approveFromPreview(true)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {previewActingApprove === true ? <><Loader2 size={16} className="animate-spin" /> جارٍ الاعتماد...</> : <><Check size={16} strokeWidth={3} /> اعتماد</>}
                </button>
                <button
                  onClick={() => approveFromPreview(false)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  {previewActingApprove === false ? <><Loader2 size={16} className="animate-spin" /> جارٍ الإرجاع...</> : <>☉ رجّع لشركة التشغيل</>}
                </button>
              </div>
            )}
            {preview.attStatus === "approved" && preview.attId && canEditApproved(preview.siteId) && (
              <button
                onClick={() => setEditTarget({ attId: preview.attId!, siteId: preview.siteId, siteName: preview.card?.siteName ?? "", date: preview.date, shift: preview.shift })}
                className="mt-2 w-full flex items-center justify-center gap-1.5 rounded-xl bg-white/10 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform"
              >
                ✎ تعديل الأرقام
              </button>
            )}
            </div>
          </div>
        </div>
      )}

      {editTarget && (
        <AttendanceEditForm
          attId={editTarget.attId}
          siteId={editTarget.siteId}
          siteName={editTarget.siteName}
          date={editTarget.date}
          shift={editTarget.shift}
          onClose={() => setEditTarget(null)}
          onSaved={() => { reload(); loadPending(); setPreview(null); }}
        />
      )}

      {excelSite && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" onClick={() => setExcelSite(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-white border-b border-gray-100">
              <span className="text-sm font-bold text-brand-900">{excelSite.name}</span>
              <button onClick={() => setExcelSite(null)} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center active:scale-90">
                <X size={15} strokeWidth={2.5} />
              </button>
            </div>
            <SiteMonthlySheet role="sm" variant="compact" externalSites={sites.map((s) => ({ id: s.id, name: s.name }))} externalSiteId={excelSite.id} />
          </div>
        </div>
      )}

      {datePickerPos && (
        <>
          <div className="fixed inset-0 z-[109]" onClick={() => setDatePickerPos(null)} />
          <div
            className="fixed z-[110] w-[240px] max-w-[calc(100vw-16px)] rounded-2xl bg-white shadow-2xl p-3"
            style={{ top: datePickerPos.top, left: datePickerPos.left }}
          >
            <MiniCalendar
              value={attViewDate}
              max={date}
              onChange={(d) => { setAttViewDate(d); setDatePickerPos(null); }}
            />
          </div>
        </>
      )}

      {showPendingList && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-5" onClick={() => setShowPendingList(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-[340px] max-h-[80vh] overflow-y-auto rounded-2xl bg-white p-3" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-sm font-bold text-brand-900">التمام المعلّق ({pendingList.length})</span>
              <button onClick={() => setShowPendingList(false)} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:scale-90">
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
            <div className="space-y-1.5">
              {pendingList.map((p, i) => (
                <div key={`${p.kind}-${p.siteId}-${p.date}-${p.shift}-${i}`} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <span className="block text-[12px] font-bold text-brand-900 truncate">{p.siteName}</span>
                    <span className="block text-[10px] text-gray-400">
                      {new Date(p.date + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
                      {" · "}{p.shift === "day" ? "Day shift" : "Night shift"}
                      {" · "}
                      <span className={p.kind === "missing" ? "text-red-500 font-bold" : "text-amber-500 font-bold"}>
                        {p.kind === "missing" ? "لسه متسجّلش" : "بانتظار الاعتماد"}
                      </span>
                    </span>
                  </div>
                  {p.kind === "approve" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => { setShowPendingList(false); openPreview(p.siteId, p.siteName, p.date, p.shift); }}
                        aria-label="معاينة"
                        className="w-7 h-7 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center active:scale-90 shrink-0"
                      >
                        <Eye size={13} />
                      </button>
                      {canApprove(p.siteId) && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!p.attId) return;
                            setPendingActingId(p.attId);
                            try { await setAttendanceStatus(p.attId, true); } finally { setPendingActingId(null); }
                          }}
                          disabled={approving}
                          aria-label="اعتماد"
                          className="px-3 h-7 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center gap-1 active:scale-90 shrink-0 disabled:opacity-50"
                        >
                          {pendingActingId === p.attId ? <Loader2 size={12} className="animate-spin" /> : "اعتماد"}
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPendingList(false);
                        setRaiseFormTarget({ siteId: p.siteId, siteName: p.siteName, date: p.date, shift: p.shift });
                      }}
                      aria-label="تسجيل"
                      className="px-3 h-7 rounded-full bg-brand-lime text-brand-900 text-[11px] font-bold flex items-center justify-center active:scale-90 shrink-0"
                    >
                      تسجيل
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {showSitePicker && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-5" onClick={() => setShowSitePicker(false)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-[300px] rounded-2xl bg-white p-3" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-sm font-bold text-brand-900">اختر الموقع</span>
              <button onClick={() => setShowSitePicker(false)} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:scale-90">
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
            <div className="space-y-1.5">
              {sites.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => { setShowSitePicker(false); setRaiseFormTarget({ siteId: s.id, siteName: s.name, date: attViewDate, shift: viewShift }); }}
                  className="w-full text-right rounded-xl bg-gray-50 hover:bg-gray-100 px-3 py-2.5 text-sm font-bold text-brand-900"
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {raiseFormTarget && (
        <AttendanceRaiseForm
          siteId={raiseFormTarget.siteId}
          siteName={raiseFormTarget.siteName}
          shift={raiseFormTarget.shift}
          date={raiseFormTarget.date}
          operatorId={myRole === "site_manager" ? null : activeOperatorId}
          allowInstantApprove={canApprove(raiseFormTarget.siteId)}
          onClose={() => setRaiseFormTarget(null)}
          onSaved={() => { reload(); loadPending(); }}
        />
      )}
    </div>
  );
}
