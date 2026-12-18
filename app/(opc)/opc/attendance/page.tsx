"use client";

import { useState,useEffect,useCallback,useRef } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getOperationalContext } from "@/lib/utils/operationalDay";
import { generateCode } from "@/lib/utils/generateCode";
import { compressImage } from "@/lib/utils/image";
import HelpTip from "@/components/ui/HelpTip";
import { useActiveOperator,useActiveOperatorControls } from "@/components/opc/ActiveOperatorProvider";
import { Bell,ChevronDown,X } from "lucide-react";
import AttendanceCardActions from "@/components/attendance/AttendanceCardActions";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { fetchCombinedAttendanceCard } from "@/lib/utils/fetchCombinedAttendanceCard";
import TypableCount from "@/components/attendance/TypableCount";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

type Site = { id: string; name: string; client: string };
type Shift = "day" | "night";

const OPC_UNGROUPED_KEY = "__ungrouped__";

type RoleEntry = { roleId: string; role: string; required: number; present: number };
type EquipEntry = { equipTypeId: string; name: string; contractual: number; available: number; damaged: boolean; note: string };

type Submission = {
  id?: string;
  status?: string;
  siteId: string;
  shift: Shift;
  date: string;
  code: string;
  approvedAt: string | null;
  roles: { role: string; required: number; present: number; shortage: number }[];
  equipment: { name: string; contractual: number; available: number; shortage: number; damaged: boolean; note: string }[];
  totalRequired: number;
  totalPresent: number;
  coverage: number;
  submittedAt: string;
};

function subToExportData(sub: Submission, siteName: string): ExportData {
  return {
    siteId: sub.siteId,
    siteName,
    shiftLabel: sub.shift === "day" ? "الوردية النهارية" : "الوردية الليلية",
    date: sub.date,
    code: sub.code,
    approvedAt: sub.approvedAt,
    submittedAt: sub.submittedAt,
    totalRequired: sub.totalRequired,
    totalPresent: sub.totalPresent,
    coverage: sub.coverage,
    roles: sub.roles.map((r) => ({ name: r.role, required: r.required, present: r.present })),
    equipment: sub.equipment.map((e) => ({
      name: e.name, contractual: e.contractual, available: e.available, damaged: e.damaged, note: e.note,
    })),
  };
}

type View = "list" | "form" | "review" | "summary";

type LineRow = {
  id: string;
  required_count: number;
  display_order: number;
  ref_manpower_roles: { id: string; name_ar: string } | null;
};
type EquipRow = {
  contractual_qty: number;
  ref_equipment_types: { id: string; name_ar: string } | null;
};

function subKey(siteId: string, shift: Shift, date: string) {
  return `${siteId}-${shift}-${date}`;
}

function coveragePct(present: number, required: number) {
  return required > 0 ? Math.round((present / required) * 100) : 0;
}

function barColor(pct: number) {
  if (pct === 0) return "bg-red-500";
  if (pct < 100) return "bg-amber-400";
  return "bg-emerald-500";
}

function inputStyle(present: number, required: number, touched: boolean): string {
  const base = "w-20 h-14 text-center text-2xl font-black border-2 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-300 transition-colors";
  if (!touched || present === 0) return `${base} border-gray-200 bg-white text-gray-700`;
  if (present < required)        return `${base} border-amber-300 bg-amber-50  text-amber-700`;
  return                               `${base} border-emerald-400 bg-emerald-50 text-emerald-700`;
}

function coverageTextColor(pct: number) {
  if (pct === 0)   return "text-red-500";
  if (pct < 100)   return "text-amber-500";
  return "text-emerald-600";
}

function shiftTimeRange(shift: Shift): string {
  return shift === "day" ? "08:00 – 20:00" : "20:00 – 08:00";
}

export default function AttendancePage() {
  const supabase = createClient();
  const { operatorId } = useActiveOperator();
  const { selectSite } = useActiveOperatorControls();
  const searchParams = useSearchParams();
  const { has: hasCap } = useCapabilities();
  const [opcActing, setOpcActing] = useState<string | null>(null);

  const [now, setNow] = useState(() => new Date());
  const [view, setView] = useState<View>("list");

  const [sites, setSites] = useState<Site[]>([]);
  const [sitesWithStructure, setSitesWithStructure] = useState<Set<string>>(new Set());
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  const [shiftIds, setShiftIds] = useState<{ day: string; night: string } | null>(null);

  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  useEffect(() => { if (selectedSite) selectSite(selectedSite.id); }, [selectedSite, selectSite]);
  const [formShift, setFormShift] = useState<Shift>("day");
  const [roleEntries, setRoleEntries] = useState<RoleEntry[]>([]);
  const [equipEntries, setEquipEntries] = useState<EquipEntry[]>([]);
  const [touched, setTouched] = useState<boolean[]>([]);
  const [loadingForm, setLoadingForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [formDate, setFormDate] = useState("");
  const [backfillModalSite, setBackfillModalSite] = useState<Site | null>(null);

  const [versionId, setVersionId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissions, setSubmissions] = useState<Record<string, Submission>>({});
  const [reopenedKeys, setReopenedKeys] = useState<Set<string>>(new Set());
  const [lastSub, setLastSub] = useState<Submission | null>(null);
  const [requirePhotos, setRequirePhotos] = useState(false);
  const [logbookPhotoUrl, setLogbookPhotoUrl] = useState<string | null>(null);
  const [teamPhotoUrls, setTeamPhotoUrls] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState<"logbook" | "team" | null>(null);

  const assignedSiteIdsRef = useRef<string[]>([]);

  type MissingRow = { siteId: string; siteName: string; date: string; shift: Shift };
  const [missingList, setMissingList] = useState<MissingRow[]>([]);
  const [showMissingList, setShowMissingList] = useState(false);

  const loadMissing = useCallback(async () => {
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
    if (!meRow) { setMissingList([]); return; }
    const { data: assignRows } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const siteIds = (assignRows ?? []).map((r) => r.site_id as string);
    if (siteIds.length === 0) { setMissingList([]); return; }

    const [sitesRes, structRes] = await Promise.all([
      supabase.from("sites").select("id, name_ar").eq("status", "active").in("id", siteIds),
      supabase.from("site_structures").select("site_id").eq("status", "active").in("site_id", siteIds),
    ]);
    const siteNameById: Record<string, string> = {};
    (sitesRes.data ?? []).forEach((s: { id: string; name_ar: string }) => { siteNameById[s.id] = s.name_ar; });
    const structuredSiteIds = new Set((structRes.data ?? []).map((r: { site_id: string }) => r.site_id));

    const ctx = getOperationalContext();
    const monthPrefix = ctx.date.slice(0, 7);
    const monthStart = `${monthPrefix}-01`;

    const { data: existRows } = await supabase.from("attendance")
      .select("site_id, operational_date, shifts(code)")
      .in("site_id", siteIds).gte("operational_date", monthStart).lte("operational_date", ctx.date);
    type ExistRow = { site_id: string; operational_date: string; shifts: { code: string } | null };
    const existSet = new Set(
      ((existRows ?? []) as unknown as ExistRow[]).map((r) => `${r.site_id}|${r.operational_date}|${r.shifts?.code === "SHF-NIGHT" ? "night" : "day"}`)
    );

    const missing: MissingRow[] = [];
    for (const siteId of siteIds) {
      if (!structuredSiteIds.has(siteId)) continue;
      const siteName = siteNameById[siteId] ?? "—";
      for (let d = 1; d <= 31; d++) {
        const dateStr = `${monthPrefix}-${String(d).padStart(2, "0")}`;
        if (dateStr > ctx.date) break;
        const nightDue = dateStr < ctx.date || (dateStr === ctx.date && ctx.shift === "night");
        if (!existSet.has(`${siteId}|${dateStr}|day`)) missing.push({ siteId, siteName, date: dateStr, shift: "day" });
        if (nightDue && !existSet.has(`${siteId}|${dateStr}|night`)) missing.push({ siteId, siteName, date: dateStr, shift: "night" });
      }
    }
    setMissingList(missing.sort((a, b) => a.date.localeCompare(b.date)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set());
  const toggleGroup = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  const [combinedCards, setCombinedCards] = useState<Record<string, ExportData>>({});
  const loadCombinedCards = useCallback(async () => {
    const ctx = getOperationalContext();
    const groups = new Map<string, string[]>();
    sites.forEach((s) => {
      const key = s.client || OPC_UNGROUPED_KEY;
      const arr = groups.get(key);
      if (arr) arr.push(s.id); else groups.set(key, [s.id]);
    });
    const entries = Array.from(groups.entries()).filter(([key, ids]) => key !== OPC_UNGROUPED_KEY && ids.length > 1);
    if (entries.length === 0) { setCombinedCards({}); return; }
    const results = await Promise.all(entries.map(([label, ids]) => fetchCombinedAttendanceCard(label, ids, ctx.shift, ctx.date)));
    const next: Record<string, ExportData> = {};
    entries.forEach(([label], i) => { next[label] = results[i].card; });
    setCombinedCards(next);
  }, [sites]);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    supabase.from("system_settings").select("require_attendance_photos").eq("id", 1).maybeSingle()
      .then(({ data }) => setRequirePhotos(!!data?.require_attendance_photos));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function uploadPhoto(file: File): Promise<string | null> {
    const compressed = await compressImage(file);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
    const { error: upErr } = await supabase.storage.from("attendance-photos").upload(path, compressed);
    if (upErr) return null;
    const { data } = supabase.storage.from("attendance-photos").getPublicUrl(path);
    return data.publicUrl;
  }

  async function handleLogbookPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto("logbook");
    const url = await uploadPhoto(file);
    if (url) setLogbookPhotoUrl(url);
    setUploadingPhoto(null);
  }

  async function handleTeamPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || teamPhotoUrls.length >= 3) return;
    setUploadingPhoto("team");
    const url = await uploadPhoto(file);
    if (url) setTeamPhotoUrls((prev) => [...prev, url]);
    setUploadingPhoto(null);
  }

  async function opcApprove(sub: Submission) {
    if (!sub.id || opcActing) return;
    setOpcActing(sub.id);
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const { data: userRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
    await supabase.from("attendance")
      .update({ status: "approved", approved_by: userRow?.id ?? null, updated_at: new Date().toISOString() })
      .eq("id", sub.id);
    setLastSub((p) => (p && p.id === sub.id ? { ...p, status: "approved", approvedAt: new Date().toISOString() } : p));
    setOpcActing(null);
    await loadList();
  }
  async function opcReturn(sub: Submission) {
    if (!sub.id || opcActing) return;
    setOpcActing(sub.id);
    await supabase.from("attendance")
      .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
      .eq("id", sub.id);
    setLastSub((p) => (p && p.id === sub.id ? { ...p, status: "draft" } : p));
    setOpcActing(null);
    await loadList();
  }

  const loadList = useCallback(async () => {
    setLoadingList(true);
    setListError("");

    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", authUser?.id ?? "")
        .maybeSingle();

      let assignedSiteIds: string[] = [];
      if (meRow) {
        const { data: assignRows } = await supabase
          .from("user_site_assignments")
          .select("site_id")
          .eq("user_id", meRow.id)
          .eq("status", "active");
        assignedSiteIds = (assignRows ?? []).map((r) => r.site_id as string);
      }
      assignedSiteIdsRef.current = assignedSiteIds;

      const sitesRes = await supabase
        .from("sites")
        .select("id, name_ar, client_id")
        .eq("status", "active")
        .in("id", assignedSiteIds.length ? assignedSiteIds : ["__none__"])
        .order("name_ar");

      if (sitesRes.error) {
        setListError(`خطأ في تحميل المواقع: ${sitesRes.error.message}`);
        setSites([]);
      } else if (!meRow) {
        setListError("تعذر التعرف على المستخدم الحالي، أعد تسجيل الدخول");
        setSites([]);
      } else if (!sitesRes.data || sitesRes.data.length === 0) {
        setSites([]);
      } else {
        const clientIds = Array.from(new Set(sitesRes.data.map((s: { client_id: string | null }) => s.client_id).filter(Boolean))) as string[];
        const clientsRes = await supabase.from("clients").select("id, name_ar").in("id", clientIds.length ? clientIds : ["__none__"]);

        const clientMap: Record<string, string> = {};
        (clientsRes.data ?? []).forEach((c: { id: string; name_ar: string }) => { clientMap[c.id] = c.name_ar; });

        setSites(
          (sitesRes.data as { id: string; name_ar: string; client_id: string | null }[]).map((s) => ({
            id: s.id,
            name: s.name_ar,
            client: s.client_id ? (clientMap[s.client_id] ?? "") : "",
          }))
        );
      }

      const shiftsRes = await supabase.from("shifts").select("id, code").in("code", ["SHF-DAY", "SHF-NIGHT"]);
      const dayId   = shiftsRes.data?.find((s) => s.code === "SHF-DAY")?.id   ?? "";
      const nightId = shiftsRes.data?.find((s) => s.code === "SHF-NIGHT")?.id ?? "";
      setShiftIds({ day: dayId, night: nightId });

      const structRes = await supabase.from("site_structures").select("site_id").eq("status", "active");
      setSitesWithStructure(new Set((structRes.data ?? []).map((r) => r.site_id as string)));

      if (dayId || nightId) {
        const { data: todayAtt } = await supabase
          .from("attendance")
          .select(
            "id, code, site_id, shift_id, status, recorded_at, updated_at, attendance_lines(required_count, present_count, ref_manpower_roles(name_ar)), attendance_equipment(contractual_qty, available_qty, damaged_flag, damaged_note, ref_equipment_types(name_ar))"
          )
          .eq("operational_date", today)
          .in("status", ["draft", "submitted", "approved"]);

        type TodayAttRow = {
          id: string;
          code: string;
          site_id: string;
          shift_id: string;
          status: string;
          recorded_at: string | null;
          updated_at: string | null;
          attendance_lines: { required_count: number; present_count: number; ref_manpower_roles: { name_ar: string } | null }[];
          attendance_equipment: { contractual_qty: number; available_qty: number; damaged_flag: boolean; damaged_note: string | null; ref_equipment_types: { name_ar: string } | null }[];
        };

        const restored: Record<string, Submission> = {};
        const reopened = new Set<string>();

        ((todayAtt ?? []) as unknown as TodayAttRow[]).forEach((a) => {
          const shift: Shift = a.shift_id === dayId ? "day" : "night";
          const key = subKey(a.site_id, shift, today);

          if (a.status === "draft") {
            reopened.add(key);
            return;
          }

          const roles = (a.attendance_lines ?? []).map((l) => ({
            role: l.ref_manpower_roles?.name_ar ?? "—",
            required: l.required_count,
            present: l.present_count,
            shortage: Math.max(0, l.required_count - l.present_count),
          }));
          const equipment = (a.attendance_equipment ?? []).map((e) => ({
            name: e.ref_equipment_types?.name_ar ?? "—",
            contractual: e.contractual_qty,
            available: e.available_qty,
            shortage: Math.max(0, e.contractual_qty - e.available_qty),
            damaged: e.damaged_flag,
            note: e.damaged_note ?? "",
          }));
          const totalRequired = roles.reduce((s, r) => s + r.required, 0);
          const totalPresent  = roles.reduce((s, r) => s + r.present, 0);
          restored[key] = {
            id: a.id,
            status: a.status,
            siteId: a.site_id,
            shift,
            date: today,
            code: a.code ?? "",
            approvedAt: a.status === "approved" ? a.updated_at ?? null : null,
            roles,
            equipment,
            totalRequired,
            totalPresent,
            coverage: coveragePct(totalPresent, totalRequired),
            submittedAt: a.recorded_at ?? new Date().toISOString(),
          };
        });
        setSubmissions(restored);
        setReopenedKeys(reopened);
      }

    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[Attendance] loadList error:", msg);
      setListError("فشل الاتصال بالخادم — تحقق من الإنترنت وحاول مرة أخرى");
      setSites([]);
    }

    setLoadingList(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { loadMissing(); }, [loadMissing]);
  useEffect(() => { loadCombinedCards(); }, [loadCombinedCards]);

  useLiveRefresh({
    name: "opc-attendance",
    tables: ["attendance"],
    accept: (_t, payload) => {
      const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as { site_id?: string } | undefined;
      return !row?.site_id || assignedSiteIdsRef.current.includes(row.site_id);
    },
    onRefresh: () => Promise.all([loadList(), loadMissing(), loadCombinedCards()]),
  });

  const { shift: currentShift, date: today } = getOperationalContext(now);

  async function openForm(site: Site, shift: Shift, dateOverride?: string) {
    setSelectedSite(site);
    setFormShift(shift);
    setFormDate(dateOverride ?? today);
    setRoleEntries([]);
    setEquipEntries([]);
    setTouched([]);
    setFormError("");
    setLogbookPhotoUrl(null);
    setTeamPhotoUrls([]);
    setLoadingForm(true);
    setView("form");

    const shiftId = shift === "day" ? shiftIds?.day : shiftIds?.night;
    if (!shiftId) {
      setFormError("لم يتم تحميل بيانات الورديات، أعد المحاولة");
      setLoadingForm(false);
      return;
    }

    const { data: struct } = await supabase
      .from("site_structures")
      .select("id")
      .eq("site_id", site.id)
      .eq("status", "active")
      .maybeSingle();

    if (!struct) {
      setFormError("لا يوجد هيكل تنظيمي لهذا الموقع");
      setLoadingForm(false);
      return;
    }

    const { data: version } = await supabase
      .from("site_structure_versions")
      .select("id")
      .eq("site_structure_id", struct.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!version) {
      setFormError("لا يوجد إصدار هيكل لهذا الموقع");
      setLoadingForm(false);
      return;
    }

    setVersionId(version.id);

    const [linesRes, equipRes] = await Promise.all([
      supabase
        .from("structure_lines")
        .select("id, required_count, display_order, ref_manpower_roles(id, name_ar)")
        .eq("version_id", version.id)
        .eq("shift_id", shiftId)
        .order("display_order"),
      supabase
        .from("site_equipment")
        .select("contractual_qty, ref_equipment_types(id, name_ar)")
        .eq("site_id", site.id)
        .eq("status", "active"),
    ]);

    setRoleEntries(
      ((linesRes.data ?? []) as unknown as LineRow[]).map((l) => ({
        roleId: l.ref_manpower_roles?.id ?? "",
        role: l.ref_manpower_roles?.name_ar ?? "—",
        required: l.required_count,
        present: 0,
      }))
    );

    setEquipEntries(
      ((equipRes.data ?? []) as unknown as EquipRow[]).map((e) => ({
        equipTypeId: e.ref_equipment_types?.id ?? "",
        name: e.ref_equipment_types?.name_ar ?? "—",
        contractual: e.contractual_qty,
        available: e.contractual_qty,
        damaged: false,
        note: "",
      }))
    );

    setLoadingForm(false);
  }

  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current) return;
    if (loadingList || sites.length === 0) return;
    const siteId = searchParams.get("siteId");
    const shift = searchParams.get("shift");
    const date = searchParams.get("date");
    if (!siteId || !shift || !date) return;
    const site = sites.find((s) => s.id === siteId);
    if (!site) return;
    deepLinkHandled.current = true;
    openForm(site, shift === "night" ? "night" : "day", date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingList, sites, searchParams]);

  const totalRequired = roleEntries.reduce((s, r) => s + r.required, 0);
  const totalPresent  = roleEntries.reduce((s, r) => s + r.present, 0);
  const pct           = coveragePct(totalPresent, totalRequired);
  const allZero       = totalPresent === 0;

  async function confirmSubmit() {
    if (!selectedSite || !shiftIds) return;
    if (requirePhotos && (!logbookPhotoUrl || teamPhotoUrls.length === 0)) {
      setFormError("التوثيق إجباري: لازم صورة دفتر التمام وصورة واحدة على الأقل للأفراد");
      return;
    }
    setSubmitting(true);
    setFormError("");

    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      const shiftId = formShift === "day" ? shiftIds.day : shiftIds.night;

      const { data: userRow } = await supabase
        .from("users")
        .select("id")
        .eq("auth_user_id", currentUser?.id ?? "")
        .maybeSingle();
      const submittedBy = userRow?.id ?? null;

      const { data: existing } = await supabase
        .from("attendance")
        .select("id, code, status")
        .eq("site_id", selectedSite.id)
        .eq("shift_id", shiftId)
        .eq("operational_date", formDate)
        .maybeSingle();

      if (existing && (existing.status === "submitted" || existing.status === "approved")) {
        setFormError("تم إرسال هذه الوردية بالفعل — جارٍ التحديث...");
        await loadList();
        setView("list");
        setSubmitting(false);
        return;
      }

      let attId: string;
      let subCode = existing?.code ?? "";

      if (existing) {
        attId = existing.id;
        const { error: updErr } = await supabase
          .from("attendance")
          .update({
            structure_version_id: versionId ?? undefined,
            status: "submitted",
            submitted_by: submittedBy,
            operator_id: operatorId,
            approved_by: null,
            recorded_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            logbook_photo_url: logbookPhotoUrl,
            team_photo_urls: teamPhotoUrls,
          })
          .eq("id", attId);
        if (updErr) {
          setFormError(updErr.message);
          setSubmitting(false);
          return;
        }
        await supabase.from("attendance_lines").delete().eq("attendance_id", attId);
        await supabase.from("attendance_equipment").delete().eq("attendance_id", attId);
      } else {
        const code = await generateCode(supabase, "attendance", "ATT");
        subCode = code;

        const { data: att, error: attErr } = await supabase
          .from("attendance")
          .insert({
            code,
            site_id: selectedSite.id,
            shift_id: shiftId,
            structure_version_id: versionId ?? undefined,
            operational_date: formDate,
            status: "submitted",
            submitted_by: submittedBy,
            operator_id: operatorId,
            recorded_at: new Date().toISOString(),
            logbook_photo_url: logbookPhotoUrl,
            team_photo_urls: teamPhotoUrls,
          })
          .select("id")
          .single();

        if (attErr || !att) {
          setFormError(attErr?.message ?? "فشل حفظ الحضور، حاول مرة أخرى");
          setSubmitting(false);
          return;
        }
        attId = att.id;
      }

      const validLines = roleEntries.filter((r) => r.roleId);
      if (validLines.length > 0) {
        await supabase.from("attendance_lines").insert(
          validLines.map((r) => ({
            attendance_id: attId,
            role_id: r.roleId,
            required_count: r.required,
            present_count: r.present,
          }))
        );
      }

      const validEquip = equipEntries.filter((e) => e.equipTypeId);
      if (validEquip.length > 0) {
        await supabase.from("attendance_equipment").insert(
          validEquip.map((e) => ({
            attendance_id: attId,
            equipment_type_id: e.equipTypeId,
            contractual_qty: e.contractual,
            available_qty: e.available,
            damaged_flag: e.damaged,
            damaged_note: e.note || null,
          }))
        );
      }

      const roles = roleEntries.map((r) => ({
        role: r.role, required: r.required, present: r.present,
        shortage: Math.max(0, r.required - r.present),
      }));
      const equipment = equipEntries.map((e) => ({
        name: e.name, contractual: e.contractual, available: e.available,
        shortage: Math.max(0, e.contractual - e.available), damaged: e.damaged, note: e.note,
      }));
      const sub: Submission = {
        id: attId, status: "submitted",
        siteId: selectedSite.id, shift: formShift, date: formDate,
        code: subCode, approvedAt: null,
        roles, equipment, totalRequired, totalPresent, coverage: pct,
        submittedAt: new Date().toISOString(),
      };
      setSubmissions((prev) => ({ ...prev, [subKey(selectedSite.id, formShift, formDate)]: sub }));
      setReopenedKeys((prev) => { const next = new Set(prev); next.delete(subKey(selectedSite.id, formShift, formDate)); return next; });
      setLastSub(sub);
      setView("summary");
      loadMissing();
      loadCombinedCards();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "خطأ غير متوقع");
    }

    setSubmitting(false);
  }

  if (view === "list") {
    const clientGroups = new Map<string, Site[]>();
    sites.forEach((s) => {
      const key = s.client || OPC_UNGROUPED_KEY;
      const arr = clientGroups.get(key);
      if (arr) arr.push(s); else clientGroups.set(key, [s]);
    });

    const renderSiteCard = (site: Site) => {
      const key        = subKey(site.id, currentShift, today);
      const submitted  = !!submissions[key];
      const sub        = submissions[key];
      const hasStruct  = sitesWithStructure.has(site.id);
      const isReopened = reopenedKeys.has(key);

      return (
        <div key={site.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 pt-4 pb-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold text-gray-900">{site.name}</p>
                <span className="inline-block mt-0.5 text-[11px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                  {site.client}
                </span>
              </div>

              {submitted ? (
                <div className="text-left">
                  <p className={`text-2xl font-black leading-none ${coverageTextColor(sub.coverage)}`}>
                    {sub.coverage}%
                  </p>
                  <p className="text-[10px] text-gray-400 mt-0.5">تغطية</p>
                </div>
              ) : isReopened ? (
                <span className="text-[11px] px-2.5 py-1 rounded-full font-medium bg-amber-50 text-amber-600">
                  رجعلك تمام تصحّحه
                </span>
              ) : (
                <span className={`text-[11px] px-2.5 py-1 rounded-full font-medium ${
                  hasStruct ? "bg-blue-50 text-blue-600" : "bg-gray-100 text-gray-400"
                }`}>
                  {hasStruct ? "في الانتظار" : "لا يوجد هيكل"}
                </span>
              )}
            </div>

            {submitted && (
              <div className="mt-3">
                <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${barColor(sub.coverage)}`}
                    style={{ width: `${sub.coverage}%` }}
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  {sub.totalPresent} من {sub.totalRequired} ·{" "}
                  {new Date(sub.submittedAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-gray-50 px-4 py-2.5">
            {submitted ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-gray-400">
                    {sub.status === "approved" ? "✓ معتمد · " : ""}{sub.totalPresent}/{sub.totalRequired} · تغطية {sub.coverage}%
                  </p>
                  <AttendanceCardActions data={subToExportData(sub, site.name)} size={38} />
                </div>
                {(() => {
                  const cApprove = hasCap("attendance.approve", sub.siteId);
                  const cReturn  = hasCap("attendance.return", sub.siteId);
                  if (!(sub.status === "submitted" && sub.id && (cApprove || cReturn))) return null;
                  return (
                    <div className="flex gap-2">
                      {cApprove && (
                        <button
                          onClick={() => opcApprove(sub)}
                          disabled={opcActing === sub.id}
                          className="flex-1 bg-emerald-600 text-white text-xs py-2 rounded-lg font-bold hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {opcActing === sub.id ? "..." : "✓ اعتماد"}
                        </button>
                      )}
                      {cReturn && (
                        <button
                          onClick={() => opcReturn(sub)}
                          disabled={opcActing === sub.id}
                          className={`${cApprove ? "px-3" : "flex-1"} border border-amber-200 bg-amber-50 text-amber-700 text-xs py-2 rounded-lg font-bold hover:bg-amber-100 disabled:opacity-50`}
                        >
                          ↩ رجّع لشركة التشغيل
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>
            ) : !hasStruct ? (
              <p className="text-center text-xs text-gray-400 py-1">لا يوجد هيكل لهذا الموقع</p>
            ) : (
              <button
                onClick={() => openForm(site, currentShift)}
                className="w-full bg-blue-600 text-white text-sm py-3 rounded-xl font-bold hover:bg-blue-700 active:scale-[0.98] transition-all shadow-sm shadow-blue-200"
              >
                {currentShift === "day" ? "☀️ تسجيل النهار" : "🌙 تسجيل الليل"}
              </button>
            )}
            {hasStruct && (
              <button
                onClick={() => setBackfillModalSite(site)}
                className="w-full mt-1.5 text-[11px] text-gray-400 hover:text-blue-600 py-1"
              >
                ⏱ نسيت تسجّل يوم فات؟
              </button>
            )}
          </div>
        </div>
      );
    };

    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 px-4 pt-5 pb-24">

        <div className="mb-4 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-lg font-bold text-gray-900">الحضور اليومي</h1>
              <HelpTip
                title="تسجيل الحضور — إزاي تشتغل؟"
                items={[
                  { label: "في الانتظار", desc: "لسه ما سجّلت الوردية دي — دوس عليها وابدأ التسجيل.", color: "blue" },
                  { label: "رجعلك تمام تصحّحه", desc: "مدير الموقع لقى رقم غلط ورجّع السجل ليك — ادخل واكتب الأرقام الصحيحة وابعتها تاني.", color: "amber" },
                  { label: "تغطية %", desc: 'بعد ما تبعت، هتشوف نسبة الحاضرين مقابل المطلوب بدل حالة "في الانتظار".', color: "emerald" },
                ]}
              />
            </div>
            <p suppressHydrationWarning className="text-xs text-gray-500 mt-0.5">
              {currentShift === "day" ? "☀️" : "🌙"}{" "}
              {new Date(today).toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => missingList.length > 0 && setShowMissingList(true)}
            aria-label="التمام المعلّق"
            disabled={missingList.length === 0}
            className="relative w-9 h-9 rounded-full bg-white border border-gray-100 shadow-sm text-gray-500 flex items-center justify-center active:scale-90 disabled:opacity-40 shrink-0"
          >
            <Bell size={16} />
            {missingList.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-[4px] rounded-full bg-red-500 text-white text-[10px] font-extrabold flex items-center justify-center leading-none">
                {missingList.length}
              </span>
            )}
          </button>
        </div>

        {listError && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mb-3 flex items-start gap-2">
            <span className="text-amber-500 text-sm mt-0.5">⚠️</span>
            <p className="text-xs text-amber-700">{listError}</p>
          </div>
        )}

        {loadingList ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 h-28 animate-pulse" />
            ))}
          </div>
        ) : sites.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-4xl mb-3">📍</p>
            <p className="text-gray-500 font-medium text-sm">مفيش مواقع معيّنة لك حالياً</p>
            <p className="text-gray-400 text-xs mt-1">كلّم الإدارة العليا عشان تعيّنك على الموقع المناسب</p>
          </div>
        ) : (
        <div className="space-y-3">
          {Array.from(clientGroups.entries()).map(([groupKey, groupSites]) => {
            if (groupSites.length === 1) return renderSiteCard(groupSites[0]);

            const isOpen = openGroups.has(groupKey);
            const combinedCard = combinedCards[groupKey];
            const subs = groupSites.map((s) => submissions[subKey(s.id, currentShift, today)]).filter(Boolean);
            const needsAttention = groupSites.length - subs.filter((s) => s!.status === "approved").length;

            return (
              <div key={groupKey} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-4 pt-4 pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-bold text-gray-900">{groupKey}</p>
                      <span className="inline-flex items-center gap-1.5 mt-0.5">
                        <span className="text-[11px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                          {groupSites.length} مواقع
                        </span>
                        {needsAttention > 0 && (
                          <span className="text-[11px] bg-amber-50 text-amber-600 px-2 py-0.5 rounded-full font-medium">
                            {needsAttention} لسه
                          </span>
                        )}
                      </span>
                    </div>
                    {combinedCard && combinedCard.totalRequired > 0 && (
                      <div className="text-left">
                        <p className={`text-2xl font-black leading-none ${coverageTextColor(combinedCard.coverage)}`}>
                          {combinedCard.coverage}%
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">تغطية مجمّعة</p>
                      </div>
                    )}
                  </div>
                  {combinedCard && combinedCard.totalRequired > 0 && (
                    <div className="mt-3">
                      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${barColor(combinedCard.coverage)}`} style={{ width: `${combinedCard.coverage}%` }} />
                      </div>
                      <p className="text-[11px] text-gray-400 mt-1">
                        {combinedCard.totalPresent} من {combinedCard.totalRequired} عبر {subs.length} من {groupSites.length} مواقع سجّلت
                      </p>
                    </div>
                  )}
                </div>
                <div className="border-t border-gray-50 px-4 py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleGroup(groupKey)}
                    className="flex items-center gap-1 text-[12px] font-bold text-blue-600"
                  >
                    <ChevronDown size={14} className={`transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    {isOpen ? "قفل تفاصيل المواقع" : "تفاصيل كل موقع لوحده"}
                  </button>
                  {combinedCard && <AttendanceCardActions data={combinedCard} size={38} />}
                </div>
                {isOpen && (
                  <div className="px-3 pb-3 space-y-3 border-t border-gray-50 pt-3 bg-gray-50/60">
                    {groupSites.map((s) => renderSiteCard(s))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}

        {backfillModalSite && (
          <BackfillDatePicker
            site={backfillModalSite}
            shiftIds={shiftIds}
            onClose={() => setBackfillModalSite(null)}
            onPick={(shift, date) => { setBackfillModalSite(null); openForm(backfillModalSite, shift, date); }}
          />
        )}

        {showMissingList && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-5" onClick={() => setShowMissingList(false)}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <div className="relative w-full max-w-[340px] max-h-[80vh] overflow-y-auto rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-sm font-bold text-gray-900">التمام المعلّق ({missingList.length})</span>
                <button onClick={() => setShowMissingList(false)} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center active:scale-90">
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>
              <div className="space-y-1.5">
                {missingList.map((m, i) => (
                  <div key={`${m.siteId}-${m.date}-${m.shift}-${i}`} className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <span className="block text-[12px] font-bold text-gray-900 truncate">{m.siteName}</span>
                      <span className="block text-[10px] text-gray-400">
                        {new Date(m.date + "T00:00:00").toLocaleDateString("ar-EG", { weekday: "short", day: "numeric", month: "short" })}
                        {" · "}{m.shift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"}
                        {" · "}<span className="text-red-500 font-bold">لسه متسجّلش</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMissingList(false);
                        const site = sites.find((s) => s.id === m.siteId);
                        if (site) openForm(site, m.shift, m.date);
                      }}
                      aria-label="تسجيل"
                      className="px-3 h-7 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center active:scale-90 shrink-0"
                    >
                      تسجيل
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </div>
    );
  }

  if (view === "form" && selectedSite) {
    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 pb-28">

        <div className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm">
          <div className="flex items-center gap-2 px-4 pt-3 pb-2">
            <button
              onClick={() => setView("list")}
              className="w-9 h-9 flex items-center justify-center text-blue-600 text-2xl rounded-xl hover:bg-blue-50"
            >
              ‹
            </button>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-gray-900 text-sm truncate">{selectedSite.name}</p>
              <p className="text-[11px] text-gray-400">
                {formShift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"} ({shiftTimeRange(formShift)}) ·{" "}
                {new Date(formDate).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}
                {formDate !== today && (
                  <span className="mr-1.5 text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full font-medium">⏱ يوم فات</span>
                )}
              </p>
            </div>
          </div>

          <div className="px-4 pb-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] text-gray-400 font-medium">التغطية الآنية</span>
              <span className={`text-sm font-black ${coverageTextColor(pct)}`}>{pct}%</span>
            </div>
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-200 ${barColor(pct)}`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>
        </div>

        {loadingForm && (
          <div className="px-4 pt-4 space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 h-20 animate-pulse" />
            ))}
          </div>
        )}

        {formError && !loadingForm && (
          <div className="mx-4 mt-4 bg-red-50 border border-red-200 rounded-2xl px-4 py-4 text-center">
            <p className="text-red-600 font-medium text-sm">{formError}</p>
            <button
              onClick={() => setView("list")}
              className="mt-3 text-xs text-red-500 underline"
            >
              رجوع للمواقع
            </button>
          </div>
        )}

        <div className={`px-4 pt-4 space-y-2 ${loadingForm || formError ? "hidden" : ""}`}>
          {roleEntries.map((row, i) => {
            const isTouched = !!touched[i];
            const mini      = coveragePct(row.present, row.required);
            return (
              <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3.5 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-gray-800 mb-1.5">{row.role}</p>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        !isTouched ? "bg-gray-300" : mini === 0 ? "bg-red-400" : mini < 100 ? "bg-amber-400" : "bg-emerald-500"
                      }`}
                      style={{ width: isTouched ? `${Math.min(mini, 100)}%` : "0%" }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0, (isTouched ? row.present : 0) - 1);
                      setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: next } : r));
                      setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                    }}
                    className="w-11 h-11 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-xl font-bold flex items-center justify-center active:bg-gray-100"
                  >
                    −
                  </button>
                  <TypableCount
                    className={inputStyle(row.present, row.required, isTouched)}
                    display={isTouched ? row.present : row.required === 0 ? 0 : "—"}
                    initial={isTouched ? String(row.present) : ""}
                    max={row.required}
                    onCommit={(n) => {
                      setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: n } : r));
                      setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(row.required, (isTouched ? row.present : 0) + 1);
                      setRoleEntries((prev) => prev.map((r, j) => j === i ? { ...r, present: next } : r));
                      setTouched((prev) => { const t = [...prev]; t[i] = true; return t; });
                    }}
                    className="w-11 h-11 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-xl font-bold flex items-center justify-center active:bg-gray-100"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}

          {equipEntries.length > 0 && (
            <>
              <div className="flex items-center gap-3 mt-4 mb-2 px-1">
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">المعدات</span>
                <div className="flex-1 h-px bg-gray-200" />
              </div>
              {equipEntries.map((row, i) => {
                const mini = coveragePct(row.available, row.contractual);
                const isTouched = row.available > 0 || row.damaged;
                return (
                  <div key={i} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3.5">
                    <div className="flex items-center gap-4 mb-2.5">
                      <div className="flex-1">
                        <p className="text-sm font-bold text-gray-800 mb-1.5">{row.name}</p>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-200 ${
                              !isTouched ? "bg-gray-300" : mini === 0 ? "bg-red-400" : mini < 100 ? "bg-amber-400" : "bg-emerald-500"
                            }`}
                            style={{ width: isTouched ? `${Math.min(mini, 100)}%` : "0%" }}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.max(0, row.available - 1);
                            setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: next } : r));
                          }}
                          className="w-11 h-11 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-xl font-bold flex items-center justify-center active:bg-gray-100"
                        >
                          −
                        </button>
                        <TypableCount
                          className={inputStyle(row.available, row.contractual, isTouched)}
                          display={row.available === 0 ? (row.contractual === 0 ? 0 : "—") : row.available}
                          initial={row.available === 0 ? "" : String(row.available)}
                          max={row.contractual}
                          onCommit={(n) => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: n } : r))}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.min(row.contractual, row.available + 1);
                            setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, available: next } : r));
                          }}
                          className="w-11 h-11 rounded-xl border-2 border-gray-200 bg-white text-gray-600 text-xl font-bold flex items-center justify-center active:bg-gray-100"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, damaged: !r.damaged, note: r.damaged ? "" : r.note } : r))}
                        className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                          row.damaged
                            ? "bg-orange-50 border-orange-200 text-orange-600"
                            : "border-gray-200 text-gray-400 hover:bg-gray-50"
                        }`}
                      >
                        ⚠️ تالف
                      </button>
                      {row.damaged && (
                        <input
                          value={row.note}
                          onChange={(e) => setEquipEntries((prev) => prev.map((r, j) => j === i ? { ...r, note: e.target.value } : r))}
                          placeholder="وصف التلف..."
                          className="flex-1 text-xs border border-orange-200 bg-orange-50 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-orange-200"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {!loadingForm && !formError && (
          <div className="fixed bottom-[34px] right-0 left-0 z-30 bg-white border-t border-gray-100 px-4 py-3" dir="rtl">
            <button
              onClick={() => setView("review")}
              disabled={allZero}
              className={`w-full py-4 rounded-2xl text-sm font-bold transition-all ${
                allZero
                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.98] shadow-lg shadow-blue-100"
              }`}
            >
              {allZero ? "أدخل عدد الحاضرين أولاً" : "مراجعة قبل الإرسال ←"}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (view === "review" && selectedSite) {
    const totalShortage = roleEntries.reduce((s, r) => s + Math.max(0, r.required - r.present), 0);

    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 pb-28">

        <div className="bg-white border-b border-gray-100 sticky top-0 z-10 shadow-sm px-4 py-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setView("form")}
              className="w-9 h-9 flex items-center justify-center text-blue-600 text-2xl rounded-xl hover:bg-blue-50"
            >
              ‹
            </button>
            <div>
              <p className="font-bold text-gray-900">مراجعة الحضور</p>
              <p className="text-[11px] text-gray-400">
                {selectedSite.name} · {formShift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"}
              </p>
            </div>
          </div>
        </div>

        <div className="px-4 pt-4 space-y-3">

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-600">إجمالي التغطية</span>
              <span className={`text-3xl font-black ${coverageTextColor(pct)}`}>{pct}%</span>
            </div>
            <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mb-3">
              <div className={`h-full rounded-full ${barColor(pct)}`} style={{ width: `${pct}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-blue-50 rounded-xl py-2.5">
                <p className="text-lg font-black text-blue-700">{totalPresent}</p>
                <p className="text-[10px] text-blue-400">القوة الموجودة</p>
              </div>
              <div className="bg-gray-50 rounded-xl py-2.5">
                <p className="text-lg font-black text-gray-700">{totalRequired}</p>
                <p className="text-[10px] text-gray-400">مطلوب</p>
              </div>
              <div className={`rounded-xl py-2.5 ${totalShortage > 0 ? "bg-red-50" : "bg-emerald-50"}`}>
                <p className={`text-lg font-black ${totalShortage > 0 ? "text-red-600" : "text-emerald-600"}`}>
                  {totalShortage}
                </p>
                <p className={`text-[10px] ${totalShortage > 0 ? "text-red-400" : "text-emerald-400"}`}>العجز</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
            {roleEntries.map((r, i) => {
              const shortage = Math.max(0, r.required - r.present);
              return (
                <div key={i} className="px-4 py-4 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{r.role}</p>
                    <p className="text-[11px] text-gray-400">من {r.required}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-2xl font-black ${shortage > 0 ? "text-red-600" : "text-emerald-600"}`}>
                      {r.present}
                    </span>
                    {shortage > 0 && (
                      <span className="text-[11px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-semibold">
                        عجز {shortage}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {equipEntries.some((e) => e.available > 0 || e.damaged) && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-gray-50">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">المعدات</p>
              </div>
              <div className="divide-y divide-gray-50">
                {equipEntries.map((e, i) => {
                  const shortage = Math.max(0, e.contractual - e.available);
                  return (
                    <div key={i} className="px-4 py-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-800">{e.name}</p>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-gray-500">{e.available}/{e.contractual}</span>
                          {shortage > 0 && (
                            <span className="text-[11px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-semibold">
                              عجز {shortage}
                            </span>
                          )}
                        </div>
                      </div>
                      {e.damaged && (
                        <p className="text-[11px] text-orange-600 mt-1">
                          ⚠️ تالف{e.note ? ` — ${e.note}` : ""}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <p className="text-sm font-bold text-gray-800 mb-3">
              📷 توثيق {requirePhotos && <span className="text-red-500">*</span>}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="cursor-pointer">
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleLogbookPhoto} />
                <div className="aspect-square rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center overflow-hidden bg-gray-50">
                  {uploadingPhoto === "logbook" ? (
                    <span className="text-xs text-gray-400">...</span>
                  ) : logbookPhotoUrl ? (
                    <img src={logbookPhotoUrl} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-2xl">📓</span>
                  )}
                </div>
                <p className="text-[10px] text-gray-400 text-center mt-1">دفتر التمام</p>
              </label>
              <label className="cursor-pointer">
                {teamPhotoUrls.length < 3 && (
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleTeamPhoto} />
                )}
                <div className="aspect-square rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center overflow-hidden bg-gray-50 relative">
                  {uploadingPhoto === "team" ? (
                    <span className="text-xs text-gray-400">...</span>
                  ) : teamPhotoUrls.length > 0 ? (
                    <>
                      <img src={teamPhotoUrls[teamPhotoUrls.length - 1]} alt="" className="w-full h-full object-cover" />
                      <span className="absolute top-1 left-1 bg-blue-600 text-white text-[10px] px-1.5 py-0.5 rounded-full">{teamPhotoUrls.length}/3</span>
                    </>
                  ) : (
                    <span className="text-2xl">👥</span>
                  )}
                </div>
                <p className="text-[10px] text-gray-400 text-center mt-1">صورة الأفراد (حتى 3)</p>
              </label>
            </div>
          </div>
        </div>

        <div className="fixed bottom-[34px] right-0 left-0 z-30 bg-white border-t border-gray-100 px-4 pt-3 pb-4" dir="rtl">
          {formError && (
            <div className="mb-3 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 flex items-start gap-2">
              <span className="text-red-500 mt-0.5 flex-shrink-0">⚠️</span>
              <p className="text-xs text-red-700 leading-relaxed">{formError}</p>
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => { setView("form"); setFormError(""); }}
              className="shrink-0 border border-gray-200 text-gray-700 px-5 py-3.5 rounded-2xl text-sm font-semibold hover:bg-gray-50 transition-colors"
            >
              تعديل
            </button>
            <button
              onClick={confirmSubmit}
              disabled={submitting}
              className={`flex-1 py-3.5 rounded-2xl text-sm font-bold transition-all shadow-lg shadow-blue-100 ${
                submitting
                  ? "bg-blue-400 text-white cursor-not-allowed"
                  : "bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.98]"
              }`}
            >
              {submitting ? "جارٍ الإرسال..." : "تأكيد الإرسال ✓"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === "summary" && lastSub) {
    const sub  = lastSub;
    const site = sites.find((s) => s.id === sub.siteId);
    const totalShort = sub.roles.reduce((s, r) => s + r.shortage, 0);

    return (
      <div dir="rtl" className="min-h-screen bg-gray-50 px-4 pt-5 pb-24">

        <div className="flex items-center gap-2 mb-5">
          <button
            onClick={() => setView("list")}
            className="w-9 h-9 flex items-center justify-center text-blue-600 text-2xl rounded-xl hover:bg-blue-50"
          >
            ‹
          </button>
          <span className="text-sm text-gray-500">رجوع للمواقع</span>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3.5 mb-3 flex items-center gap-3">
          <span className="text-3xl">✅</span>
          <div>
            <p className="font-bold text-emerald-800">تم الإرسال بنجاح</p>
            <p className="text-[11px] text-emerald-600 mt-0.5">
              {new Date(sub.submittedAt).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 mb-4 bg-white rounded-2xl border border-gray-100 shadow-sm px-4 py-3">
          <span className="text-xs font-medium text-gray-500">كارت التمام</span>
          <AttendanceCardActions data={subToExportData(sub, site?.name ?? "—")} size={40} />
        </div>

        {(() => {
          const cApprove = hasCap("attendance.approve", sub.siteId);
          const cReturn  = hasCap("attendance.return", sub.siteId);
          if (!(sub.status === "submitted" && sub.id && (cApprove || cReturn))) return null;
          return (
            <div className="flex gap-2 mb-4">
              {cApprove && (
                <button
                  onClick={() => opcApprove(sub)}
                  disabled={opcActing === sub.id}
                  className="flex-1 bg-emerald-600 text-white text-sm py-2.5 rounded-xl font-bold hover:bg-emerald-700 disabled:opacity-50"
                >
                  {opcActing === sub.id ? "..." : "✓ اعتماد التمام"}
                </button>
              )}
              {cReturn && (
                <button
                  onClick={() => opcReturn(sub)}
                  disabled={opcActing === sub.id}
                  className={`${cApprove ? "px-4" : "flex-1"} border border-amber-200 bg-amber-50 text-amber-700 text-sm py-2.5 rounded-xl font-bold hover:bg-amber-100 disabled:opacity-50`}
                >
                  ↩ رجّع لشركة التشغيل
                </button>
              )}
            </div>
          );
        })()}

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-4">
          <div className="flex items-start justify-between mb-1">
            <div>
              <p className="font-bold text-gray-900">{site?.name}</p>
              <p className="text-xs text-gray-500 mt-0.5">
                {sub.shift === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"} ·{" "}
                {new Date(sub.date).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}
              </p>
            </div>
            <div className="text-left">
              <p className={`text-3xl font-black leading-none ${coverageTextColor(sub.coverage)}`}>
                {sub.coverage}%
              </p>
              <p className="text-[10px] text-gray-400 mt-0.5">تغطية</p>
            </div>
          </div>

          <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden my-3">
            <div className={`h-full rounded-full ${barColor(sub.coverage)}`} style={{ width: `${sub.coverage}%` }} />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-blue-50 rounded-xl py-2.5">
              <p className="text-lg font-black text-blue-700">{sub.totalPresent}</p>
              <p className="text-[10px] text-blue-400">القوة الموجودة</p>
            </div>
            <div className="bg-gray-50 rounded-xl py-2.5">
              <p className="text-lg font-black text-gray-700">{sub.totalRequired}</p>
              <p className="text-[10px] text-gray-400">مطلوب</p>
            </div>
            <div className={`rounded-xl py-2.5 ${totalShort > 0 ? "bg-red-50" : "bg-emerald-50"}`}>
              <p className={`text-lg font-black ${totalShort > 0 ? "text-red-600" : "text-emerald-600"}`}>
                {totalShort}
              </p>
              <p className={`text-[10px] ${totalShort > 0 ? "text-red-400" : "text-emerald-400"}`}>العجز</p>
            </div>
          </div>
        </div>

        <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2 px-1">تفصيل الأفراد</p>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50 mb-4">
          {sub.roles.map((r, i) => (
            <div key={i} className="px-4 py-3.5 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-800">{r.role}</p>
                <p className="text-[11px] text-gray-400">{r.present} من {r.required}</p>
              </div>
              {r.shortage > 0 ? (
                <span className="text-[11px] bg-red-50 text-red-600 px-2.5 py-1 rounded-full font-semibold">
                  عجز {r.shortage}
                </span>
              ) : (
                <span className="text-[11px] bg-emerald-50 text-emerald-600 px-2.5 py-1 rounded-full font-medium">
                  ✓ مكتمل
                </span>
              )}
            </div>
          ))}
        </div>

        {sub.equipment.length > 0 && (
          <>
            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2 px-1">المعدات</p>
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-50">
              {sub.equipment.map((e, i) => (
                <div key={i} className="px-4 py-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-800">{e.name}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-400">{e.available}/{e.contractual}</span>
                      {e.shortage > 0 ? (
                        <span className="text-[11px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-semibold">
                          عجز {e.shortage}
                        </span>
                      ) : (
                        <span className="text-[11px] bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full">✓</span>
                      )}
                    </div>
                  </div>
                  {e.damaged && (
                    <p className="text-[11px] text-orange-600 mt-1.5 bg-orange-50 px-2.5 py-1 rounded-lg">
                      ⚠️ تالف{e.note ? ` — ${e.note}` : ""}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return null;
}

function BackfillDatePicker({ site, shiftIds, onClose, onPick }: {
  site: Site;
  shiftIds: { day: string; night: string } | null;
  onClose: () => void;
  onPick: (shift: Shift, date: string) => void;
}) {
  const supabase = createClient();
  const [shift, setShift] = useState<Shift>("day");
  const [date, setDate] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  async function handleContinue() {
    if (!date) { setError("اختار التاريخ الأول"); return; }
    if (!shiftIds) { setError("لسه البيانات بتتحمّل، حاول تاني بعد شوية"); return; }
    setChecking(true);
    setError("");
    const shiftId = shift === "day" ? shiftIds.day : shiftIds.night;
    const { data } = await supabase
      .from("attendance")
      .select("id, status")
      .eq("site_id", site.id)
      .eq("shift_id", shiftId)
      .eq("operational_date", date)
      .maybeSingle();
    setChecking(false);
    if (data && (data.status === "submitted" || data.status === "approved")) {
      setError("اليوم ده متسجّل بالفعل لنفس الوردية — لو الرقم غلط، مدير الموقع لازم يرجّعه أولاً");
      return;
    }
    onPick(shift, date);
  }

  const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl shadow-xl p-5">
        <h3 className="font-bold text-gray-900 mb-1">تسجيل يوم فات — {site.name}</h3>
        <p className="text-xs text-gray-400 mb-4">اختار اليوم والوردية — هيتسجّل بعلامة "يوم فات" وينتظر اعتماد مدير الموقع.</p>
        {error && <p className="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-3">{error}</p>}
        <div className="flex gap-2 mb-3">
          {(["day", "night"] as const).map((sh) => (
            <button key={sh} onClick={() => setShift(sh)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition-colors ${
                shift === sh ? "bg-blue-600 text-white border-blue-600" : "border-gray-200 text-gray-600 hover:bg-gray-50"
              }`}>
              {sh === "day" ? "☀️ الوردية النهارية" : "🌙 الوردية الليلية"}
            </button>
          ))}
        </div>
        <input
          type="date"
          value={date}
          max={yesterday}
          onChange={(e) => setDate(e.target.value)}
          className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm mb-4 focus:outline-none focus:ring-2 focus:ring-blue-300"
          dir="ltr"
        />
        <div className="flex gap-2">
          <button onClick={onClose} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0">
            <X size={16} className="text-white" strokeWidth={2.5} />
          </button>
          <button onClick={handleContinue} disabled={checking}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
            {checking ? "..." : "متابعة ←"}
          </button>
        </div>
      </div>
    </div>
  );
}
