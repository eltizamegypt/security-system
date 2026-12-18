"use client";

import { useState,useEffect,useCallback,useMemo,useRef,type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { X,Download,CheckCircle2,FileBarChart2,PartyPopper } from "lucide-react";
import {
fetchReportCategories,
fetchAttachmentsForEntries,
fetchAllCategoryFields,
markDailyReportSent,
fetchSiteReportCategoryDefault,
fetchCategoryDefaultOptionsFor,
resolveAutoFillDefaults,
EMPTY_CATEGORY_OPTIONS,
ReportCategory,
DailyReportEntry,
SiteReportCategoryDefault,
CategoryOptionsByField,
} from "@/lib/utils/dailyEvents";
import { fetchDeploymentPointsForSite,type DeploymentPoint } from "@/lib/utils/incidents";
import { fetchActiveOperators,type SiteOperator } from "@/lib/utils/siteOperators";
import { ComboField } from "@/components/incidents/IncidentForm";
import DailyReportSendModal from "@/components/daily-events/DailyReportSendModal";
import DailyReportContent from "@/components/daily-events/DailyReportContent";
import { generateCombinedDailyWorkbook } from "@/lib/utils/dailyReportExcel";
import { useCapabilities } from "@/lib/utils/useCapabilities";

type Person = { id: string; full_name_ar: string };

type Site = { id: string; name: string };
type ExportTarget = "daily_report" | "operations" | "none";
type Row = DailyReportEntry & {
  categoryName: string; categoryCode: string; categoryTarget: ExportTarget; operationalDate: string;
  photos: string[]; timeLabel: string;
};

function toLocalDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 mb-1.5">
      <span className="w-[7px] h-[7px] bg-transparent shrink-0" aria-hidden="true" />
      <span className="w-[7px] h-[7px] bg-transparent shrink-0" aria-hidden="true" />
      <p className="text-[9px] text-gray-400">{children}</p>
    </div>
  );
}

function addDays(dateStr: string, n: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + n);
  return toLocalDateStr(d);
}

export default function DailyReportReviewContent({ onClose }: { onClose?: () => void }) {
  const desk = false;
  const supabase = createClient();
  const { has: hasCap } = useCapabilities();
  const [view, setView] = useState<"review" | "full">("review");

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const canSendEmail = hasCap("daily_report.send_email", selectedSite?.id);
  const [loadingSites, setLoadingSites] = useState(true);

  const [categories, setCategories] = useState<ReportCategory[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [lastSentDate, setLastSentDate] = useState<string | null>(null);
  const [alreadyCaughtUp, setAlreadyCaughtUp] = useState(false);
  const [showSendModal, setShowSendModal] = useState(false);
  const [decided, setDecided] = useState<Set<string>>(new Set());

  const [selectedCat, setSelectedCat] = useState<ReportCategory | null>(null);
  const [categoryFieldKeys, setCategoryFieldKeys] = useState<Record<string, Set<string>>>({});
  const [deploymentPoints, setDeploymentPoints] = useState<DeploymentPoint[]>([]);
  const [siteUsers, setSiteUsers] = useState<Person[]>([]);
  const [catConfig, setCatConfig] = useState<SiteReportCategoryDefault | null>(null);
  const [catOptions, setCatOptions] = useState<CategoryOptionsByField>(EMPTY_CATEGORY_OPTIONS);
  const catConfigCache = useRef<Map<string, { def: SiteReportCategoryDefault | null; opts: CategoryOptionsByField }>>(new Map());
  const currentIdRef = useRef<string | null>(null);
  const [operators, setOperators] = useState<SiteOperator[]>([]);
  const [operatorId, setOperatorId] = useState<string | null>(null);
  const [locZone, setLocZone] = useState("");
  const [locZonePointId, setLocZonePointId] = useState<string | null>(null);
  const [locBuilding, setLocBuilding] = useState("");
  const [locUnit, setLocUnit] = useState("");
  const [entryDate, setEntryDate] = useState("");
  const [entryTime, setEntryTime] = useState("");
  const [reporterId, setReporterId] = useState<string | null>(null);
  const [reporterText, setReporterText] = useState("");
  const [receiverId, setReceiverId] = useState<string | null>(null);
  const [receiverText, setReceiverText] = useState("");
  const [responsibilityText, setResponsibilityText] = useState("");
  const [actionTaken, setActionTaken] = useState("");
  const [reporterQuery, setReporterQuery] = useState("");
  const [receiverQuery, setReceiverQuery] = useState("");

  const yesterday = toLocalDateStr(new Date(Date.now() - 86400000));
  const yesterdayDate = new Date(yesterday + "T00:00:00");
  const yesterdayLabel = yesterdayDate.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }
    const { data: assignRows } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length >= 1) setSelectedSite((prev) => prev ?? list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);

  useEffect(() => {
    if (!selectedSite) return;
    fetchReportCategories(supabase, selectedSite.id).then(async (cats) => {
      const logCats = cats.filter((c) => c.section_kind === "log");
      setCategories(logCats);
      const fieldsMap = await fetchAllCategoryFields(supabase, logCats.map((c) => c.id));
      const keysMap: Record<string, Set<string>> = {};
      Object.entries(fieldsMap).forEach(([catId, fields]) => { keysMap[catId] = new Set(fields.map((f) => f.field_key)); });
      setCategoryFieldKeys(keysMap);
    });
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedSite) return;
    fetchDeploymentPointsForSite(supabase, selectedSite.id).then(setDeploymentPoints);
    fetchActiveOperators(supabase, selectedSite.id).then(setOperators);
    supabase.from("user_site_assignments").select("users(id, full_name_ar)").eq("site_id", selectedSite.id).eq("status", "active")
      .then(({ data }) => {
        type AssignRow = { users: Person | null };
        const people = ((data ?? []) as unknown as AssignRow[]).map((a) => a.users).filter((u): u is Person => !!u);
        setSiteUsers(people);
      });
  }, [selectedSite]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadPendingDays = useCallback(async () => {
    if (!selectedSite) return;
    setLoadingRows(true);
    setDecided(new Set());

    const { data: lastSent } = await supabase
      .from("daily_reports")
      .select("operational_date")
      .eq("site_id", selectedSite.id)
      .eq("status", "sent")
      .order("operational_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    const lastSentD = lastSent?.operational_date ?? null;
    setLastSentDate(lastSentD);

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const rawStart = lastSentD ? addDays(lastSentD, 1) : monthStart;
    const rangeStart = rawStart > monthStart ? rawStart : monthStart;

    if (rangeStart > yesterday) {
      setAlreadyCaughtUp(true);
      setRows([]);
      setLoadingRows(false);
      return;
    }
    setAlreadyCaughtUp(false);

    const { data: reportRows } = await supabase
      .from("daily_reports")
      .select("id, operational_date")
      .eq("site_id", selectedSite.id)
      .gte("operational_date", rangeStart)
      .lte("operational_date", yesterday);

    const reportList = (reportRows ?? []) as { id: string; operational_date: string }[];
    if (reportList.length === 0) { setRows([]); setLoadingRows(false); return; }

    const dateByReportId: Record<string, string> = {};
    reportList.forEach((r) => { dateByReportId[r.id] = r.operational_date; });

    const { data } = await supabase
      .from("daily_report_entries")
      .select("*, ref_report_categories(name_ar, code, export_target)")
      .in("daily_report_id", reportList.map((r) => r.id))
      .eq("section_kind", "log")
      .order("entry_time", { ascending: true });

    type RawRow = DailyReportEntry & { ref_report_categories: { name_ar: string; code: string; export_target: string | null } | null };
    const list = (data ?? []) as unknown as RawRow[];
    const photoMap = await fetchAttachmentsForEntries(supabase, list.map((r) => r.id));

    setRows(
      list.map((r) => ({
        ...r,
        categoryName: r.ref_report_categories?.name_ar ?? "—",
        categoryCode: r.ref_report_categories?.code ?? "",
        categoryTarget: (r.ref_report_categories?.export_target ?? "none") as ExportTarget,
        operationalDate: dateByReportId[r.daily_report_id] ?? "",
        photos: (photoMap[r.id] ?? []).map((p) => p.url),
        timeLabel: r.entry_time ? new Date(r.entry_time).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }) : "—",
      }))
    );
    setLoadingRows(false);
  }, [selectedSite, yesterday]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadPendingDays(); }, [loadPendingDays]);

  async function handleSent() {
    if (!selectedSite) return;
    await markDailyReportSent(supabase, selectedSite.id, yesterday);
    setLastSentDate(yesterday);
    setAlreadyCaughtUp(true);
  }

  const hasPlace = (r: Row) => !!(r.location_point_id || r.location_free);
  const dailyRows = rows.filter((r) => r.categoryTarget === "daily_report");
  const opsRows = rows.filter((r) => r.categoryTarget !== "daily_report");
  const missingPlaceRows = dailyRows.filter((r) => !hasPlace(r));
  const needsReview = [...opsRows, ...missingPlaceRows];
  const pendingDates = Array.from(new Set(rows.map((r) => r.operationalDate))).sort();

  const nowD = new Date();
  const todayStrLocal = toLocalDateStr(nowD);
  const daysInMonth = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate();
  let coveredCount = 0;
  let pendingCount = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (ds >= todayStrLocal) continue;
    if (lastSentDate && ds <= lastSentDate) coveredCount++;
    else pendingCount++;
  }
  const isLate = pendingDates.length > 1;
  const rangeLabel =
    pendingDates.length === 0
      ? yesterdayLabel
      : pendingDates.length === 1
        ? new Date(pendingDates[0] + "T00:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "long" })
        : `${new Date(pendingDates[0] + "T00:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "short" })} – ${yesterdayLabel}`;

  const queue = useMemo(() => needsReview.filter((r) => !decided.has(r.id)), [needsReview, decided]);
  const current = queue[0];
  currentIdRef.current = current?.id ?? null;
  const totalOps = needsReview.length;
  const doneOps = totalOps - queue.length;

  useEffect(() => {
    if (!current) return;
    if (current.categoryTarget === "daily_report") {
      const cat = categories.find((c) => c.code === current.categoryCode);
      if (cat) { openCat(cat); return; }
    }
    setSelectedCat(null);
  }, [current?.id, categories]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openCat(cat: ReportCategory) {
    if (!current || !selectedSite) return;
    const entry = current;
    setSelectedCat(cat);
    setLocZonePointId(entry.location_point_id ?? null);
    setLocZone(entry.location_free ?? "");
    setLocBuilding(entry.location_building ?? "");
    setLocUnit(entry.location_unit ?? "");
    const d = entry.entry_time ? new Date(entry.entry_time) : null;
    setEntryDate(d ? toLocalDateStr(d) : entry.operationalDate);
    setEntryTime(d ? `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}` : "");
    setReporterId(entry.reporter_id ?? null);
    setOperatorId(entry.operator_id ?? null);
    setReporterText(entry.reporter_text ?? "");
    setReporterQuery(""); setReceiverQuery("");
    setReceiverId(entry.receiver_id ?? null);
    setReceiverText(entry.receiver_text ?? "");
    setResponsibilityText(entry.responsibility_text ?? "");
    setActionTaken(entry.action_taken ?? "");

    let cached = catConfigCache.current.get(cat.id);
    if (!cached) {
      const [def, opts] = await Promise.all([
        fetchSiteReportCategoryDefault(supabase, selectedSite.id, cat.id),
        fetchCategoryDefaultOptionsFor(supabase, selectedSite.id, cat.id),
      ]);
      cached = { def, opts };
      catConfigCache.current.set(cat.id, cached);
    }
    if (currentIdRef.current !== entry.id) return;
    const { def, opts } = cached;
    setCatConfig(def);
    setCatOptions(opts);

    const entryHasReporter = !!(entry.reporter_id || entry.operator_id || entry.reporter_text);
    const auto = resolveAutoFillDefaults(def);
    if (!entry.responsibility_text && auto.responsibility_text) setResponsibilityText(auto.responsibility_text);
    if (!entry.action_taken && auto.action_taken) setActionTaken(auto.action_taken);
    if (!entry.receiver_id && !entry.receiver_text) {
      if (auto.receiver_id) setReceiverId(auto.receiver_id);
      else if (auto.receiver_text) setReceiverText(auto.receiver_text);
    }
    if (!entryHasReporter) {
      if (auto.operator_id) { setOperatorId(auto.operator_id); setReporterId(null); }
      else if (auto.reporter_id) { setReporterId(auto.reporter_id); setOperatorId(null); }
      else if (auto.reporter_text) setReporterText(auto.reporter_text);
    }
  }

  async function confirmCat() {
    if (!selectedCat || !current) return;
    const patch: Record<string, unknown> = { report_category_id: selectedCat.id };
    if (locZonePointId) { patch.location_point_id = locZonePointId; patch.location_free = null; }
    else { patch.location_point_id = null; patch.location_free = locZone.trim() || null; }
    patch.location_building = locBuilding.trim() || null;
    patch.location_unit = locUnit.trim() || null;
    if (entryDate && entryTime) patch.entry_time = new Date(`${entryDate}T${entryTime}:00`).toISOString();
    if ((catConfig?.reporter_mode ?? "account") === "account") {
      patch.operator_id = operatorId || null;
      patch.reporter_id = reporterId || null;
      patch.reporter_text = null;
    } else {
      const newReporterText = reporterText.trim() || null;
      patch.reporter_text = newReporterText;
      if (newReporterText || current.reporter_text) {
        patch.operator_id = null;
        patch.reporter_id = null;
      }
    }
    if ((catConfig?.receiver_mode ?? "account") === "account") {
      patch.receiver_id = receiverId || null;
      patch.receiver_text = null;
    } else {
      const newReceiverText = receiverText.trim() || null;
      patch.receiver_text = newReceiverText;
      if (newReceiverText || current.receiver_text) patch.receiver_id = null;
    }
    {
      const newResponsibilityText = responsibilityText.trim() || null;
      patch.responsibility_text = newResponsibilityText;
      if (newResponsibilityText || current.responsibility_text) patch.responsibility_id = null;
    }
    patch.action_taken = actionTaken.trim() || null;

    const row = current;
    setRows((prev) => prev.map((r) => (r.id !== row.id ? r : {
      ...r,
      categoryCode: selectedCat.code, categoryName: selectedCat.name_ar, categoryTarget: selectedCat.export_target,
      location_point_id: patch.location_point_id as string | null,
      location_free: patch.location_free as string | null,
      location_building: patch.location_building as string | null,
      location_unit: patch.location_unit as string | null,
      operator_id: (patch.operator_id !== undefined ? patch.operator_id : r.operator_id) as string | null,
      reporter_id: (patch.reporter_id !== undefined ? patch.reporter_id : r.reporter_id) as string | null,
      reporter_text: patch.reporter_text as string | null,
      receiver_id: (patch.receiver_id !== undefined ? patch.receiver_id : r.receiver_id) as string | null,
      receiver_text: patch.receiver_text as string | null,
      responsibility_id: (patch.responsibility_id !== undefined ? patch.responsibility_id : r.responsibility_id) as string | null,
      responsibility_text: patch.responsibility_text as string | null,
      action_taken: patch.action_taken as string | null,
      ...(patch.entry_time ? {
        entry_time: patch.entry_time as string,
        timeLabel: new Date(patch.entry_time as string).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
      } : {}),
    })));
    setDecided((prev) => new Set(prev).add(row.id));
    setSelectedCat(null);
    await supabase.from("daily_report_entries").update(patch).eq("id", row.id);
  }

  const activeFieldKeys = selectedCat ? (categoryFieldKeys[selectedCat.id] ?? new Set<string>()) : new Set<string>();
  const showLocation = activeFieldKeys.has("sys_zone") || activeFieldKeys.has("sys_building") || activeFieldKeys.has("sys_unit");
  const showTime = activeFieldKeys.has("sys_hour") || activeFieldKeys.has("sys_day");
  const showReporter = activeFieldKeys.has("sys_reporter");
  const showReceiver = activeFieldKeys.has("sys_receiver");
  const showResponsibility = activeFieldKeys.has("sys_responsibility");
  const showAction = activeFieldKeys.has("sys_action");

  if (view === "full") {
    return <DailyReportContent onClose={() => setView("review")} />;
  }

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p></div>;

  const sheetChips = categories.filter((c) => c.export_target === "daily_report");
  const generalCat = categories.find((c) => c.code === "general");

  const reporterOptions = [
    ...operators.map((o) => ({ id: o.id, name: o.full_name })),
    ...siteUsers.map((u) => ({ id: u.id, name: u.full_name_ar })),
  ];
  const reporterValue = operatorId
    ? (operators.find((o) => o.id === operatorId)?.full_name ?? "")
    : reporterId
      ? (siteUsers.find((u) => u.id === reporterId)?.full_name_ar ?? "")
      : reporterQuery;
  const receiverOptions = siteUsers.map((u) => ({ id: u.id, name: u.full_name_ar }));
  const receiverValue = receiverId ? (siteUsers.find((u) => u.id === receiverId)?.full_name_ar ?? "") : receiverQuery;
  const reporterMode = catConfig?.reporter_mode ?? "account";
  const receiverMode = catConfig?.receiver_mode ?? "account";
  const responsibilityMode = catConfig?.responsibility_mode ?? "fixed";
  const actionMode = catConfig?.action_mode ?? "fixed";

  return (
    <div dir="rtl" className="px-4 pt-5 pb-28 flex flex-col" style={{ minHeight: "100dvh" }}>
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold text-gray-900">{isLate ? "مراجعة الأيام المتراكمة" : "تقرير النهاردة"}</h1>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all">
            <X size={14} className="text-white" strokeWidth={2.5} />
          </button>
        )}
      </div>
      <p className="text-[12px] text-gray-400 mb-3">أحداث {isLate ? "من " : "يوم "}{rangeLabel}</p>

      {sites.length > 1 && (
        <div className="flex gap-2 mb-3 overflow-x-auto">
          {sites.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSite(s)}
              className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSite?.id === s.id ? "bg-blue-50 text-blue-600" : "border border-gray-200 text-gray-500"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}

      {!alreadyCaughtUp && pendingCount === 0 && coveredCount > 0 && (
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-[12px] font-bold">
          <CheckCircle2 size={16} /> 🔥 {coveredCount} يوم متتابع في الشهر ده
        </div>
      )}

      {alreadyCaughtUp && (
        <div className="flex items-center gap-2 mb-3 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-[12px] font-bold">
          <CheckCircle2 size={16} /> التقرير لحد أمس اتبعت بالفعل — مفيش أيام معلّقة
        </div>
      )}

      {loadingRows ? (
        <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>
      ) : rows.length === 0 ? (
        !alreadyCaughtUp && <p className="text-sm text-gray-400 text-center py-10">مفيش أحداث معلّقة للمراجعة</p>
      ) : totalOps === 0 ? (
        <div className="text-center py-14">
          <PartyPopper size={40} className="mx-auto mb-3 text-brand-lime" />
          <p className="text-[14px] font-extrabold text-gray-800">كل حاجة كاملة وجاهزة من الأول 🎉</p>
          <p className="text-[12px] text-gray-400 mt-1">{dailyRows.length} حدث جاهز في التقرير اليومي، ويمكن تنزيله من «تنزيل تقرير اليوم» أدناه.</p>
        </div>
      ) : !current ? (
        <div className="text-center py-14">
          <CheckCircle2 size={40} className="mx-auto mb-3 text-emerald-400" />
          <p className="text-[14px] font-extrabold text-gray-800">خلصت مراجعة كل حاجة ({doneOps}/{totalOps}) 🎉</p>
          <p className="text-[12px] text-gray-400 mt-1">يمكن تنزيل التقرير من «تنزيل تقرير اليوم» أدناه.</p>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[12px] font-bold text-gray-400">{doneOps + 1} من {totalOps}</span>
            <div className="flex-1 h-1.5 bg-gray-100 rounded-full mx-3 overflow-hidden">
              <div className="h-full bg-brand-lime rounded-full transition-all" style={{ width: `${(doneOps / totalOps) * 100}%` }} />
            </div>
          </div>

          <div key={current.id} className={`flex-1 flex ${desk ? "flex-row min-h-[520px]" : "flex-col"} bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden animate-cardIn`}>
            <style>{`@keyframes cardIn{from{opacity:0;transform:translateY(10px) scale(0.98)}to{opacity:1;transform:translateY(0) scale(1)}} .animate-cardIn{animation:cardIn 0.25s ease-out}`}</style>

            {!selectedCat ? (
              <>
                {current.photos.length > 0 ? (
                  <img src={current.photos[0]} alt="" className={desk ? "w-[46%] shrink-0 object-cover" : "w-full aspect-[4/3] object-cover"} />
                ) : (
                  <div className={`${desk ? "w-[46%] shrink-0" : "w-full aspect-[4/3]"} bg-gray-50 flex items-center justify-center text-gray-300 text-[12px]`}>بدون صورة</div>
                )}
                <div className="flex-1 flex flex-col p-4">
                  {pendingDates.length > 1 && (
                    <p className="text-[10.5px] font-bold text-brand-900 mb-1">{new Date(current.operationalDate + "T00:00:00").toLocaleDateString("ar-EG", { day: "numeric", month: "long" })}</p>
                  )}
                  <p className="text-[15px] font-bold text-gray-900 leading-relaxed mb-1">{current.description || "—"}</p>
                  <p className="text-[11px] text-gray-400 mb-4">{current.timeLabel}</p>

                  <p className="text-[11px] font-bold text-gray-500 mb-2">اختر الشيت المناسب لهذا البند</p>
                  <div className="grid grid-cols-2 gap-2">
                    {sheetChips.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => openCat(c)}
                        className="text-[12.5px] font-bold text-brand-900 px-3 py-3 rounded-2xl text-center leading-snug active:scale-95 transition-transform"
                        style={{ background: "linear-gradient(to left, #7EC6EE, #CEDA51)" }}
                      >
                        {c.name_ar}
                      </button>
                    ))}
                    {generalCat && (
                      <button
                        onClick={() => openCat(generalCat)}
                        className="text-[12.5px] font-bold px-3 py-3 rounded-2xl text-center leading-snug bg-gray-100 text-gray-500 active:scale-95 transition-transform"
                      >
                        {generalCat.name_ar}
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col p-3.5 gap-2 min-h-0">
                {current.photos[0] && (
                  <img src={current.photos[0]} alt="" className={`w-full ${desk ? "h-52" : "h-24"} rounded-xl object-cover shrink-0`} />
                )}
                <p className="text-[12px] font-bold text-gray-900 leading-snug truncate">{current.description || "—"}</p>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-white px-2.5 py-1.5 rounded-xl bg-brand-900">
                    <CheckCircle2 size={12} /> {selectedCat.name_ar}
                  </span>
                  <button onClick={() => setSelectedCat(null)} className="text-[10.5px] text-gray-400 font-bold underline underline-offset-2">تغيير</button>
                </div>

                {(showLocation || showTime) && (
                  <div className="bg-gray-50 rounded-2xl p-2.5 flex flex-col gap-1.5">
                    {showLocation && (
                      <div className="grid grid-cols-3 gap-1.5">
                        <ComboField
                          label="المنطقة"
                          value={locZonePointId ? (deploymentPoints.find((p) => p.id === locZonePointId)?.name ?? "") : locZone}
                          onChange={(v) => { setLocZone(v); setLocZonePointId(null); }}
                          onSelectOption={(id) => setLocZonePointId(id)}
                          options={deploymentPoints.map((p) => ({ id: p.id, name: p.name }))}
                          placeholder="بوابة ١"
                        />
                        <div>
                          <FieldLabel>المبنى</FieldLabel>
                          <input value={locBuilding} onChange={(e) => setLocBuilding(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2 py-1.5 bg-white" />
                        </div>
                        <div>
                          <FieldLabel>الوحدة</FieldLabel>
                          <input value={locUnit} onChange={(e) => setLocUnit(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2 py-1.5 bg-white" />
                        </div>
                      </div>
                    )}

                    {showTime && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="text-[9px] text-gray-400 block mb-0.5">اليوم</label>
                          <input type="date" value={entryDate} max={yesterday} onChange={(e) => setEntryDate(e.target.value)} dir="ltr" className="w-full text-[13px] border border-gray-200 rounded-lg px-2 py-1.5 bg-white" />
                        </div>
                        <div>
                          <label className="text-[9px] text-gray-400 block mb-0.5">التوقيت</label>
                          <input type="time" value={entryTime} onChange={(e) => setEntryTime(e.target.value)} dir="ltr" className="w-full text-[13px] border border-gray-200 rounded-lg px-2 py-1.5 bg-white" />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {(showReporter || showReceiver || showResponsibility || showAction) && (
                  <div className="bg-gray-50 rounded-2xl p-2.5 flex flex-col gap-1.5">
                    {(showReporter || showReceiver || showResponsibility) && (
                      <div className="grid grid-cols-3 gap-1.5">
                        {showReporter && (
                          reporterMode === "account" ? (
                            <ComboField
                              label="المبلغ"
                              value={reporterValue}
                              onChange={(v) => { setReporterQuery(v); setOperatorId(null); setReporterId(null); }}
                              onSelectOption={(id) => {
                                if (operators.some((o) => o.id === id)) { setOperatorId(id); setReporterId(null); }
                                else { setReporterId(id); setOperatorId(null); }
                              }}
                              options={reporterOptions}
                              placeholder="مين بلّغ"
                            />
                          ) : (
                            <div>
                              <FieldLabel>المبلغ</FieldLabel>
                              {reporterMode === "fixed" ? (
                                <input value={reporterText} onChange={(e) => setReporterText(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white" />
                              ) : (
                                <select value={reporterText} onChange={(e) => setReporterText(e.target.value)} className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white">
                                  <option value="">—</option>
                                  {catOptions.reporter.map((v) => <option key={v} value={v}>{v}</option>)}
                                </select>
                              )}
                            </div>
                          )
                        )}
                        {showReceiver && (
                          receiverMode === "account" ? (
                            <ComboField
                              label="المستلم"
                              value={receiverValue}
                              onChange={(v) => { setReceiverQuery(v); setReceiverId(null); }}
                              onSelectOption={(id) => setReceiverId(id)}
                              options={receiverOptions}
                              placeholder="—"
                            />
                          ) : (
                            <div>
                              <FieldLabel>المستلم</FieldLabel>
                              {receiverMode === "fixed" ? (
                                <input value={receiverText} onChange={(e) => setReceiverText(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white" />
                              ) : (
                                <select value={receiverText} onChange={(e) => setReceiverText(e.target.value)} className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white">
                                  <option value="">—</option>
                                  {catOptions.receiver.map((v) => <option key={v} value={v}>{v}</option>)}
                                </select>
                              )}
                            </div>
                          )
                        )}
                        {showResponsibility && (
                          <div>
                            <FieldLabel>المسؤولية</FieldLabel>
                            {responsibilityMode === "fixed" ? (
                              <input value={responsibilityText} onChange={(e) => setResponsibilityText(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white" />
                            ) : (
                              <select value={responsibilityText} onChange={(e) => setResponsibilityText(e.target.value)} className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white">
                                <option value="">—</option>
                                {catOptions.responsibility.map((v) => <option key={v} value={v}>{v}</option>)}
                              </select>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {showAction && (
                      <div>
                        <FieldLabel>الإجراء المتخذ</FieldLabel>
                        {actionMode === "fixed" ? (
                          <input value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} placeholder="—" className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white" />
                        ) : (
                          <select value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="w-full text-[13px] border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white">
                            <option value="">—</option>
                            {catOptions.action.map((v) => <option key={v} value={v}>{v}</option>)}
                          </select>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button
                  onClick={confirmCat}
                  className="mt-auto w-full py-2.5 rounded-2xl text-white font-bold text-[13px] bg-brand-900 active:scale-95 transition-transform"
                >
                  التالي
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className={`fixed flex items-center gap-2 z-20 ${desk ? "bottom-6 left-1/2 -translate-x-1/2 w-[min(46rem,calc(100%-2rem))]" : "bottom-16 left-4 right-4"}`}>
        {canSendEmail && (
          <button
            onClick={() => setShowSendModal(true)}
            disabled={!selectedSite}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl text-white font-bold text-[13px] bg-brand-900 shadow-lg disabled:opacity-40"
          >
            <Download size={16} /> تنزيل تقرير اليوم
          </button>
        )}
        <button
          onClick={() => setView("full")}
          className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl bg-white border border-gray-200 shadow-lg text-[12px] font-bold text-brand-900"
        >
          <FileBarChart2 size={15} /> التقرير الكامل
        </button>
      </div>

      {showSendModal && selectedSite && (
        <DailyReportSendModal
          supabase={supabase}
          siteId={selectedSite.id}
          siteName={selectedSite.name}
          year={yesterdayDate.getFullYear()}
          month={yesterdayDate.getMonth() + 1}
          workbookGenerator={generateCombinedDailyWorkbook}
          reportTitle="تقرير النهاردة (يومي + تشغيل)"
          fileLabel="Daily Report"
          onClose={() => setShowSendModal(false)}
          onSent={handleSent}
        />
      )}
    </div>
  );
}
