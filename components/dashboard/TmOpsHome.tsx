"use client";

import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { useCallback,useEffect,useLayoutEffect,useState,useRef } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { getOperationalContext } from "@/lib/utils/operationalDay";
import { useHeaderHeight } from "@/lib/utils/useHeaderHeight";
import { useImpersonationOffset } from "@/lib/utils/useImpersonationOffset";
import { AlertTriangle,ImageOff,Eye,Upload,X,Network,Check,ChevronRight,Menu } from "lucide-react";
import { clientColorAt } from "@/lib/utils/clientColors";
import EqualLogo from "./EqualLogo";
import { PickerIcon,useDoneFlash } from "@/components/ui/PickerLoading";
import AllScreensSheet from "@/components/nav/AllScreensSheet";
import { useTopManagementFullNavItems } from "@/lib/nav/topManagementMoreItems";
import { useMgmtLevel } from "@/lib/utils/useMgmtLevel";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import { logoClass,resolveSiteLogo } from "@/lib/utils/logos";
import { ExcelIcon } from "@/components/icons/BrandIcons";
import type { ExportData } from "@/lib/utils/attendanceExport";
import { fetchSiteBoth,type SiteBoth } from "@/lib/utils/orgStructure";
import QueryBadge from "@/components/dashboard/QueryBadge";
import { fetchSiteAttendanceCard,fetchDayAttendance,type DayAtt } from "@/lib/utils/fetchSiteAttendanceCard";
import { fetchCombinedAttendanceCard } from "@/lib/utils/fetchCombinedAttendanceCard";
import { TinyRing } from "@/components/dashboard/TinyRing";
import DashHeaderUser from "@/components/dashboard/DashHeaderUser";
import { openNativePicker } from "@/lib/utils/nativePicker";
import { fetchOpenQueryCounts,queryKey } from "@/lib/utils/execQueries";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

const InsightsPanel = dynamic(() => import("./InsightsPanel"), { ssr: false });

const SiteMonthlySheet = dynamic(() => import("@/components/attendance/MonthlyGridPage"), { ssr: false });

function pctColor(pct: number | null): string {
  return pct === null ? "#666" : pct >= 85 ? "#CEDA51" : pct >= 60 ? "#F59E0B" : "#DC2626";
}
function pctTextClass(pct: number | null): string {
  return pct === null ? "text-white/30" : pct >= 85 ? "text-brand-lime" : pct >= 60 ? "text-amber-400" : "text-red-400";
}

const AttendanceCardVisual = dynamic(() => import("@/components/attendance/AttendanceCardVisual"), { ssr: false });
const OrgStructurePopup = dynamic(() => import("@/components/dashboard/OrgStructurePopup"), { ssr: false });
const CompanyOrgDrawer = dynamic(() => import("@/components/dashboard/CompanyOrgDrawer"), { ssr: false });
const EventSitePreviewModal = dynamic(() => import("./EventSitePreviewModal"), { ssr: false });

type SiteIncidentItem = {
  id: string; code: string; description: string; photo: string | null;
  severityLabel: string; severityHex: string; severityRank: number; needsApproval: boolean; closed: boolean;
};

type SiteEventItem = {
  id: string; description: string; photos: string[]; categoryLabel: string; timeLabel: string;
  reporterName?: string; placeLabel?: string | null;
};

type EventMetaRow = {
  entry_time: string | null; created_at: string; location_free: string | null;
  deployment_points: { name: string } | null;
  users: { full_name_ar: string | null } | null; operator: { full_name: string | null } | null;
};
const EVENT_META_SELECT = "entry_time, location_free, deployment_points(name), users!daily_report_entries_reporter_id_fkey(full_name_ar), operator:operator_id(full_name)";
function eventMeta(r: EventMetaRow): Pick<SiteEventItem, "timeLabel" | "reporterName" | "placeLabel"> {
  return {
    timeLabel: new Date(r.entry_time ?? r.created_at).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    reporterName: r.operator?.full_name || r.users?.full_name_ar || undefined,
    placeLabel: r.deployment_points?.name ?? r.location_free ?? null,
  };
}

export type SiteHealth = {
  id: string; name: string; required: number; present: number;
  status: "not_reported" | "needs_correction" | "reported" | "approved";
  incidentsList: SiteIncidentItem[]; eventsList: SiteEventItem[];
  monthlyPresent: number;
  monthlyFull: number;
  clientName: string | null;
};

type HeroIncident = {
  code: string; description: string; site: string; photo: string | null;
  severityLabel: string; severityHex: string; needsApproval: boolean;
};

type OrgSiteNode = {
  id: string; name: string; health: number;
  roles: { name: string; order: number; required: number; present: number }[];
};
export type InsightsData = {
  contractsActive: number;
  contractsTrend: { label: string; count: number }[];
  developerPartners: { name: string; sites: number; logo: string | null; logoDark: boolean }[];
  brandLogos: { name: string; logo: string; white: boolean }[];
  siteLogos: Record<string, { url: string; white: boolean }>;
  operatingCompanyCount: number;
  cities: { city: string; count: number }[];
  sitesNoCity: number;
  companyContracted: number;
  companyDay: number;
  companyNight: number;
  companyRoles: { name: string; order: number; day: number; night: number; total: number; present: number }[];
  supervision: {
    contracted: { topName: string; topRatio: number; lowName: string; lowRatio: number } | null;
    actual: { topName: string; topRatio: number; lowName: string; lowRatio: number } | null;
  };
  incidentsLast30: number;
  incidentsPrev30: number;
  incidentTypes: { label: string; count: number }[];
  escalatedPct: number | null;
  eventsLast30: number;
  eventsPrev30: number;
  eventCategories: { label: string; count: number }[];
  eventCounters: { cars: number; units: number };
  eventSitesReporting: number;
  eventTopSites: { id: string; name: string; count: number }[];
  orgTree: { client: string; sites: OrgSiteNode[] }[];
  siteGeo: { id: string; name: string; client: string | null; lat: number; lng: number; contracted: number; photos: string[]; logo: string | null; logoWhite: boolean }[];
  sitesNoGeo: number;
  contractGroups: {
    key: string; label: string; contractName: string | null; client: string | null; opcName: string | null; siteNames: string[];
    start: string | null; end: string | null; expiringSoon: boolean; attachmentUrl: string | null; lcId: string | null;
  }[];
  contractedSiteCount: number;
  rollupClients: string[];
};

export type HomeDataV2 = {
  sites: SiteHealth[];
  insights: InsightsData | null;
  execReviewCount: number;
  openIncidents: number;
  eventsThisMonth: number;
  presentTotal: number;
  contractedTotal: number;
  hero: HeroIncident | null;
  reportByCategory: Record<string, number>;
  reportStatusBySite: Record<string, { status: string; sentAt: string | null; approverName: string | null }>;
  roleDeficit: { name: string; required: number; present: number; order: number }[];
  totalRequiredByRoleAllSites: Record<string, number>;
  weekTrend: { date: string; pct: number | null; present: number; required: number }[];
  supervisionRatio: number | null;
  bestSiteName: string | null;
  worstSiteName: string | null;
  queryOpenCount: number;
  queryAnsweredCount: number;
};

function severityColor(nameAr: string): string {
  const s = nameAr || "";
  if (/(حرج|جسيم|عالي)/.test(s)) return "#DC2626";
  if (/(متوسط)/.test(s)) return "#D97706";
  return "#7EC6EE";
}
function severityRank(nameAr: string): number {
  const s = nameAr || "";
  if (/(حرج|جسيم|عالي)/.test(s)) return 3;
  if (/(متوسط)/.test(s)) return 2;
  return 1;
}

export async function loadHomeV2(shiftCode: "day" | "night", date: string, siteScope?: string[] | null, withInsights = true): Promise<HomeDataV2 | null> {
  const supabase = createClient();
  try {
    let sitesQuery = supabase.from("sites").select("id, name_ar, created_at, city, geo_lat, geo_lng, client_id, logo_url, logo_dark_bg, logo_from_client, clients(name_ar, logo_url, logo_dark_bg, rollup_single)").eq("status", "active");
    if (siteScope && siteScope.length > 0) sitesQuery = sitesQuery.in("id", siteScope);
    const [{ data: sites }, { data: shifts }] = await Promise.all([
      sitesQuery,
      supabase.from("shifts").select("id, code"),
    ]);
    type ClientLite = { name_ar: string; logo_url: string | null; logo_dark_bg: boolean | null; rollup_single?: boolean | null };
    const siteRows = (sites ?? []) as { id: string; name_ar: string; created_at: string; city: string | null; geo_lat: number | string | null; geo_lng: number | string | null; client_id: string | null; logo_url: string | null; logo_dark_bg: boolean | null; logo_from_client: boolean | null; clients: ClientLite | ClientLite[] | null }[];
    const clientNameBySite: Record<string, string | null> = {};
    const clientLogoByName: Record<string, { url: string | null; dark: boolean }> = {};
    const mapLogoBySite: Record<string, string | null> = {};
    const siteLogos: Record<string, { url: string; white: boolean }> = {};
    const rollupClientNames = new Set<string>();
    siteRows.forEach((s) => {
      const c = s.clients;
      const cl = Array.isArray(c) ? (c[0] ?? null) : (c ?? null);
      clientNameBySite[s.id] = cl?.name_ar ?? null;
      if (cl?.name_ar) clientLogoByName[cl.name_ar] = { url: cl.logo_url ?? null, dark: !!cl.logo_dark_bg };
      const ref = resolveSiteLogo(s, cl);
      mapLogoBySite[s.id] = ref?.url ?? null;
      if (ref) siteLogos[s.id] = ref;
      if (cl?.rollup_single && cl?.name_ar) rollupClientNames.add(cl.name_ar);
    });
    const shiftId = (shifts ?? []).find(
      (s: { code: string }) => s.code === (shiftCode === "day" ? "SHF-DAY" : "SHF-NIGHT")
    )?.id;
    const siteIds = siteRows.map((s) => s.id);
    const siteName = (id: string) => siteRows.find((s) => s.id === id)?.name_ar ?? "—";

    const now = new Date(getOperationalContext().date + "T12:00:00");
    const pad2 = (n: number) => String(n).padStart(2, "0");
    const monthStartDate = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthEndDate = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(lastDayOfMonth)}`;
    const monthStartTs = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const nextMonthStartTs = new Date(now.getFullYear(), now.getMonth() + 1, 1).toISOString();

    const { data: activeContracts } = await supabase.from("contracts").select("id, code, site_id, operating_company_id, start_date, end_date, group_code, logical_contract_id, operating_companies(name_ar), logical_contracts(name, attachment_url)").eq("status", "active").in("site_id", siteIds);
    const contractSiteMap: Record<string, string> = {};
    (activeContracts ?? []).forEach((c) => { contractSiteMap[c.id] = c.site_id; });
    const contractIds = (activeContracts ?? []).map((c) => c.id);

    const { data: structures } = contractIds.length > 0
      ? await supabase.from("site_structures").select("id, contract_id").in("contract_id", contractIds)
      : { data: [] as { id: string; contract_id: string }[] };
    const structureContractMap: Record<string, string> = {};
    (structures ?? []).forEach((s) => { structureContractMap[s.id] = s.contract_id; });
    const structureIds = (structures ?? []).map((s) => s.id);

    const { data: versions } = structureIds.length > 0
      ? await supabase.from("site_structure_versions").select("id, site_structure_id, version_no, valid_from, effective_date").in("site_structure_id", structureIds)
      : { data: [] as { id: string; site_structure_id: string; version_no: number; valid_from: string | null; effective_date: string | null }[] };
    const latestVersionByStructure: Record<string, { id: string; valid_from: string | null; effective_date: string | null; version_no: number }> = {};
    (versions ?? []).forEach((v) => {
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
    const { data: structLines } = latestVersionIds.length > 0
      ? await supabase.from("structure_lines").select("version_id, shift_id, required_count, ref_manpower_roles(name_ar, display_order)").in("version_id", latestVersionIds)
      : { data: [] as { version_id: string; shift_id: string; required_count: number; ref_manpower_roles: { name_ar: string; display_order: number } | null }[] };
    const totalRequiredByRoleAllSites: Record<string, number> = {};
    (structLines ?? []).forEach((l) => {
      if (l.shift_id !== shiftId) return;
      const roleName = (l.ref_manpower_roles as { name_ar: string } | null)?.name_ar ?? "غير محدد";
      totalRequiredByRoleAllSites[roleName] = (totalRequiredByRoleAllSites[roleName] ?? 0) + (l.required_count ?? 0);
    });
    const monthlyRequiredBySite: Record<string, number> = {};
    (structLines ?? []).forEach((l) => {
      const siteId = versionToSite[l.version_id];
      if (!siteId) return;
      monthlyRequiredBySite[siteId] = (monthlyRequiredBySite[siteId] ?? 0) + (l.required_count ?? 0);
    });

    const [attRes, evBySiteRes, incidentsRichRes, severitiesRes, monthlyReportsRes, weekAttRes, monthlyPresentRes] = await Promise.all([
      shiftId
        ? supabase
            .from("attendance")
            .select("site_id, status, attendance_lines(required_count, present_count, ref_manpower_roles(name_ar, display_order))")
            .eq("operational_date", date).eq("shift_id", shiftId).in("site_id", siteIds)
        : Promise.resolve({ data: [] as never[] }),
      supabase
        .from("daily_report_entries")
        .select(`id, description, created_at, counter_payload, ref_report_categories(code, name_ar), daily_reports!inner(operational_date, site_id), ${EVENT_META_SELECT}`)
        .gte("daily_reports.operational_date", monthStartDate)
        .lte("daily_reports.operational_date", monthEndDate)
        .order("created_at", { ascending: false }),
      supabase
        .from("incidents")
        .select("id, code, description, severity_id, site_id, status, created_at")
        .or(`status.neq.sent,and(created_at.gte.${monthStartTs},created_at.lt.${nextMonthStartTs})`)
        .in("site_id", siteIds).order("created_at", { ascending: false }),
      supabase.from("ref_incident_severities").select("id, name_ar"),
      supabase
        .from("monthly_reports")
        .select("site_id, status, sent_at, approved_by, users:approved_by(full_name_ar)")
        .eq("period_month", `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`)
        .in("site_id", siteIds),
      shiftId
        ? supabase
            .from("attendance")
            .select("operational_date, attendance_lines(required_count, present_count)")
            .eq("shift_id", shiftId).in("site_id", siteIds)
            .gte("operational_date", new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10))
            .lte("operational_date", date)
        : Promise.resolve({ data: [] as never[] }),
      supabase
        .from("attendance")
        .select("site_id, attendance_lines(present_count)")
        .eq("status", "approved").in("site_id", siteIds)
        .gte("operational_date", monthStartDate).lte("operational_date", monthEndDate),
    ]);

    const richIncidents = (incidentsRichRes.data ?? []) as {
      id: string; code: string; description: string | null; severity_id: string | null;
      site_id: string; status: string; created_at: string;
    }[];
    const severities = (severitiesRes.data ?? []) as { id: string; name_ar: string }[];
    const richIds = richIncidents.map((i) => i.id);

    const [openRes, eventsRes, incPhotosRes, queryOpenRes, queryAnsweredRes] = await Promise.all([
      supabase.from("incidents").select("id", { count: "exact", head: true }).neq("status", "sent"),
      supabase
        .from("daily_report_entries")
        .select("id, daily_reports!inner(operational_date)", { count: "exact", head: true })
        .gte("daily_reports.operational_date", monthStartDate)
        .lte("daily_reports.operational_date", monthEndDate),
      richIds.length > 0
        ? supabase.from("attachments").select("entity_id, file_url").eq("entity_type", "incident").in("entity_id", richIds)
        : Promise.resolve({ data: [] as never[] }),
      supabase.from("exec_queries").select("id", { count: "exact", head: true }).eq("status", "open"),
      supabase.from("exec_queries").select("id", { count: "exact", head: true }).eq("status", "answered"),
    ]);

    const incPhotos = (incPhotosRes.data ?? []) as { entity_id: string; file_url: string }[];

    const toSiteIncident = (i: (typeof richIncidents)[number]): SiteIncidentItem => {
      const label = severities.find((sv) => sv.id === i.severity_id)?.name_ar ?? "لم تُحدد بعد";
      return {
        id: i.id, code: i.code, description: i.description ?? "بلاغ حادث بدون وصف",
        photo: incPhotos.find((p) => p.entity_id === i.id)?.file_url ?? null,
        severityLabel: label, severityHex: severityColor(label), severityRank: severityRank(label),
        needsApproval: i.status === "executive_review", closed: i.status === "sent",
      };
    };

    const execReviewList = richIncidents.filter((i) => i.status === "executive_review");
    const heroSource = [...richIncidents].sort((a, b) => {
      const aExec = a.status === "executive_review" ? 1 : 0, bExec = b.status === "executive_review" ? 1 : 0;
      if (aExec !== bExec) return bExec - aExec;
      const aRank = severityRank(severities.find((sv) => sv.id === a.severity_id)?.name_ar ?? "");
      const bRank = severityRank(severities.find((sv) => sv.id === b.severity_id)?.name_ar ?? "");
      return bRank - aRank;
    })[0] ?? null;
    const hero: HeroIncident | null = heroSource ? {
      code: heroSource.code,
      description: heroSource.description ?? "بلاغ حادث بدون وصف",
      site: siteName(heroSource.site_id),
      photo: incPhotos.find((p) => p.entity_id === heroSource.id)?.file_url ?? null,
      severityLabel: severities.find((s) => s.id === heroSource.severity_id)?.name_ar ?? "لم تُحدد بعد",
      severityHex: severityColor(severities.find((s) => s.id === heroSource.severity_id)?.name_ar ?? ""),
      needsApproval: heroSource.status === "executive_review",
    } : null;

    const reportStatusBySite: HomeDataV2["reportStatusBySite"] = {};
    ((monthlyReportsRes.data ?? []) as unknown as {
      site_id: string; status: string; sent_at: string | null; users: { full_name_ar: string } | null;
    }[]).forEach((r) => {
      reportStatusBySite[r.site_id] = { status: r.status, sentAt: r.sent_at, approverName: r.users?.full_name_ar ?? null };
    });

    const richEvents = ((evBySiteRes.data ?? []) as unknown as (EventMetaRow & {
      id: string; description: string | null; counter_payload: Record<string, number> | null;
      ref_report_categories: { code: string; name_ar: string | null } | null; daily_reports: { site_id: string } | null;
    })[]);

    const COUNTER_CODES = new Set(["car_counter", "units_under_finishing"]);
    const reportByCategory: Record<string, number> = {};
    richEvents.forEach((e) => {
      const code = e.ref_report_categories?.code;
      if (!code) return;
      if (COUNTER_CODES.has(code)) {
        const sum = Object.values(e.counter_payload ?? {}).reduce((s, v) => s + (v ?? 0), 0);
        reportByCategory[code] = (reportByCategory[code] ?? 0) + sum;
      } else {
        reportByCategory[code] = (reportByCategory[code] ?? 0) + 1;
      }
    });

    const evIds = richEvents.map((e) => e.id);
    const evPhotosRes = evIds.length > 0
      ? await supabase.from("attachments").select("entity_id, file_url").eq("entity_type", "daily_report_entry").in("entity_id", evIds)
      : { data: [] as { entity_id: string; file_url: string }[] };
    const evPhotos = (evPhotosRes.data ?? []) as { entity_id: string; file_url: string }[];

    const att = (attRes.data ?? []) as unknown as {
      site_id: string; status: string;
      attendance_lines: { required_count: number; present_count: number; ref_manpower_roles: { name_ar: string; display_order: number | null } | null }[] | null;
    }[];
    let presentTotal = 0, contractedTotal = 0;
    const roleDeficit: Record<string, { required: number; present: number; order: number }> = {};
    const monthlyPresentRows = ((monthlyPresentRes.data ?? []) as unknown as {
      site_id: string; attendance_lines: { present_count: number }[] | null;
    }[]);
    const monthlyPresentBySite: Record<string, number> = {};
    monthlyPresentRows.forEach((r) => {
      const sum = (r.attendance_lines ?? []).reduce((s, l) => s + (l.present_count ?? 0), 0);
      monthlyPresentBySite[r.site_id] = (monthlyPresentBySite[r.site_id] ?? 0) + sum;
    });
    const perSite: SiteHealth[] = siteRows.map((s) => {
      const row = att.find((a) => a.site_id === s.id);
      let required = 0, present = 0;
      for (const l of row?.attendance_lines ?? []) {
        required += l.required_count ?? 0; present += l.present_count ?? 0;
        const roleName = l.ref_manpower_roles?.name_ar ?? "غير محدد";
        const order = l.ref_manpower_roles?.display_order ?? 999;
        if (!roleDeficit[roleName]) roleDeficit[roleName] = { required: 0, present: 0, order };
        roleDeficit[roleName].required += l.required_count ?? 0;
        roleDeficit[roleName].present += l.present_count ?? 0;
      }
      presentTotal += present; contractedTotal += required;
      const status: SiteHealth["status"] =
        !row ? "not_reported" : row.status === "approved" ? "approved" : row.status === "draft" ? "needs_correction" : "reported";
      const incidentsList = richIncidents.filter((i) => i.site_id === s.id).map(toSiteIncident)
        .sort((a, b) => (b.needsApproval ? 1 : 0) - (a.needsApproval ? 1 : 0)
          || (a.closed ? 1 : 0) - (b.closed ? 1 : 0) || b.severityRank - a.severityRank);
      const eventsList: SiteEventItem[] = richEvents.filter((e) => e.daily_reports?.site_id === s.id)
        .map((e) => ({
          id: e.id,
          description: e.description ?? "حدث بدون وصف",
          photos: evPhotos.filter((p) => p.entity_id === e.id).map((p) => p.file_url),
          categoryLabel: e.ref_report_categories?.name_ar ?? "حدث",
          ...eventMeta(e),
        }));
      return {
        id: s.id, name: s.name_ar, required, present, status, incidentsList, eventsList,
        monthlyPresent: monthlyPresentBySite[s.id] ?? 0,
        monthlyFull: (monthlyRequiredBySite[s.id] ?? 0) * lastDayOfMonth,
        clientName: clientNameBySite[s.id] ?? null,
      };
    });

    const weekRows = ((weekAttRes.data ?? []) as unknown as {
      operational_date: string; attendance_lines: { required_count: number; present_count: number }[] | null;
    }[]);
    const weekMap: Record<string, { req: number; pres: number }> = {};
    weekRows.forEach((r) => {
      if (!weekMap[r.operational_date]) weekMap[r.operational_date] = { req: 0, pres: 0 };
      (r.attendance_lines ?? []).forEach((l) => {
        weekMap[r.operational_date].req += l.required_count ?? 0;
        weekMap[r.operational_date].pres += l.present_count ?? 0;
      });
    });
    const weekTrend = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10);
      const m = weekMap[d];
      return { date: d, pct: m && m.req > 0 ? Math.round((m.pres / m.req) * 100) : null, present: m?.pres ?? 0, required: m?.req ?? 0 };
    });

    const supervisorPresent = roleDeficit["Supervisor"]?.present ?? 0;
    const officerPresent = roleDeficit["Security Officer"]?.present ?? 0;
    const supervisionRatio = supervisorPresent > 0 ? Math.round((officerPresent / supervisorPresent) * 10) / 10 : null;

    const rankedSites = [...perSite].filter((s) => s.required > 0)
      .sort((a, b) => (b.present / b.required) - (a.present / a.required));
    const bestSite = rankedSites[0] ?? null;
    const worstSite = rankedSites[rankedSites.length - 1] ?? null;

    let insights: InsightsData | null = null;
    if (withInsights) {
    const sixtyAgo = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString();
    const thirtyAgo = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const [allContractsRes, incRows60Res, inc30Res, incPrev30Res, catLookupRes, attTodayAllRes, evRows60Res, brandLogosRes, sitePhotosRes] = await Promise.all([
      supabase.from("contracts").select("start_date, end_date, status"),
      supabase.from("incidents").select("id, category_id, category_free_text, created_at, status").in("site_id", siteIds).gte("created_at", sixtyAgo),
      supabase.from("incidents").select("id", { count: "exact", head: true }).in("site_id", siteIds).gte("created_at", thirtyAgo),
      supabase.from("incidents").select("id", { count: "exact", head: true }).in("site_id", siteIds).gte("created_at", sixtyAgo).lt("created_at", thirtyAgo),
      supabase.from("ref_incident_categories").select("id, name_ar"),
      shiftId
        ? supabase.from("attendance").select("site_id, attendance_lines(present_count, ref_manpower_roles(name_ar, display_order))").eq("operational_date", date).eq("shift_id", shiftId).in("site_id", siteIds)
        : Promise.resolve({ data: [] as never[] }),
      supabase.from("daily_report_entries")
        .select("id, counter_payload, created_at, ref_report_categories(code, name_ar), daily_reports!inner(site_id)")
        .gte("created_at", sixtyAgo).in("daily_reports.site_id", siteIds),
      supabase.from("insight_brand_logos").select("name, logo_url, logo_dark_bg").eq("status", "active").order("display_order"),
      supabase.from("site_photos").select("site_id, photo_url").in("site_id", siteIds).order("display_order"),
    ]);
    const brandLogos = ((brandLogosRes.data ?? []) as { name: string; logo_url: string; logo_dark_bg: boolean | null }[])
      .map((b) => ({ name: b.name, logo: b.logo_url, white: b.logo_dark_bg !== false }));
    const sitePhotosBySite: Record<string, string[]> = {};
    ((sitePhotosRes.data ?? []) as { site_id: string; photo_url: string }[]).forEach((p) => {
      (sitePhotosBySite[p.site_id] ??= []).push(p.photo_url);
    });

    const operatingCompanyCount = new Set((activeContracts ?? []).map((c) => c.operating_company_id).filter(Boolean)).size;

    const allContracts = (allContractsRes.data ?? []) as { start_date: string | null; end_date: string | null; status: string }[];
    const contractsTrend = Array.from({ length: 12 }).map((_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (11 - i) + 1, 0);
      const monthEnd = d.toISOString().slice(0, 10);
      const count = allContracts.filter((c) => {
        if (!c.start_date || c.start_date > monthEnd) return false;
        if (c.end_date && c.end_date < monthEnd) return false;
        return true;
      }).length;
      return { label: d.toLocaleDateString("en-GB", { month: "short" }), count };
    });

    const partnerMap: Record<string, number> = {};
    Object.values(clientNameBySite).forEach((n) => { if (n) partnerMap[n] = (partnerMap[n] ?? 0) + 1; });
    const developerPartners = Object.entries(partnerMap).map(([name, sites]) => ({
      name, sites,
      logo: clientLogoByName[name]?.url ?? null,
      logoDark: clientLogoByName[name]?.dark ?? false,
    })).sort((a, b) => b.sites - a.sites);

    const cityMap: Record<string, number> = {};
    let sitesNoCity = 0;
    siteRows.forEach((s) => { const c = (s.city ?? "").trim(); if (!c) sitesNoCity += 1; else cityMap[c] = (cityMap[c] ?? 0) + 1; });
    const cities = Object.entries(cityMap).map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count);

    const dayShiftId = (shifts ?? []).find((s: { code: string }) => s.code === "SHF-DAY")?.id;
    const roleMap: Record<string, { order: number; day: number; night: number }> = {};
    (structLines ?? []).forEach((l) => {
      const rm = l.ref_manpower_roles as { name_ar: string; display_order?: number } | null;
      const name = rm?.name_ar ?? "غير محدد";
      const order = rm?.display_order ?? 999;
      if (!roleMap[name]) roleMap[name] = { order, day: 0, night: 0 };
      if (l.shift_id === dayShiftId) roleMap[name].day += l.required_count ?? 0;
      else roleMap[name].night += l.required_count ?? 0;
    });
    const presentBySiteRole: Record<string, Record<string, number>> = {};
    ((attTodayAllRes.data ?? []) as unknown as { site_id: string; attendance_lines: { present_count: number; ref_manpower_roles: { name_ar: string } | null }[] | null }[])
      .forEach((r) => {
        if (!presentBySiteRole[r.site_id]) presentBySiteRole[r.site_id] = {};
        (r.attendance_lines ?? []).forEach((l) => {
          const rn = l.ref_manpower_roles?.name_ar ?? "غير محدد";
          presentBySiteRole[r.site_id][rn] = (presentBySiteRole[r.site_id][rn] ?? 0) + (l.present_count ?? 0);
        });
      });
    const requiredBySiteRole: Record<string, Record<string, { order: number; req: number }>> = {};
    (structLines ?? []).forEach((l) => {
      const siteId = versionToSite[l.version_id];
      if (!siteId) return;
      const rm = l.ref_manpower_roles as { name_ar: string; display_order?: number } | null;
      const rn = rm?.name_ar ?? "غير محدد";
      const order = rm?.display_order ?? 999;
      if (!requiredBySiteRole[siteId]) requiredBySiteRole[siteId] = {};
      if (!requiredBySiteRole[siteId][rn]) requiredBySiteRole[siteId][rn] = { order, req: 0 };
      requiredBySiteRole[siteId][rn].req += l.required_count ?? 0;
    });

    const presentByRole: Record<string, number> = {};
    Object.values(presentBySiteRole).forEach((roles) => {
      Object.entries(roles).forEach(([n, v]) => { presentByRole[n] = (presentByRole[n] ?? 0) + v; });
    });
    const companyRoles = Object.entries(roleMap)
      .map(([name, v]) => ({ name, order: v.order, day: v.day, night: v.night, total: v.day + v.night, present: presentByRole[name] ?? 0 }))
      .sort((a, b) => a.order - b.order);
    const companyContracted = companyRoles.reduce((s, r) => s + r.total, 0);
    const companyDay = companyRoles.reduce((s, r) => s + r.day, 0);
    const companyNight = companyRoles.reduce((s, r) => s + r.night, 0);

    const isSup = (n: string) => /supervisor|مشرف/i.test(n) && !/general/i.test(n);
    const isOfficer = (n: string) => /officer|فرد|أفراد/i.test(n) && !/cctv/i.test(n);
    const extremesOf = (rows: { name: string; ratio: number | null }[]) => {
      const ok = rows.filter((x): x is { name: string; ratio: number } => x.ratio !== null).sort((a, b) => b.ratio - a.ratio);
      return ok.length > 0 ? {
        topName: ok[0].name, topRatio: ok[0].ratio,
        lowName: ok[ok.length - 1].name, lowRatio: ok[ok.length - 1].ratio,
      } : null;
    };
    const supRatioActual = siteRows.map((s) => {
      const pr = presentBySiteRole[s.id] ?? {};
      let sup = 0, off = 0;
      Object.entries(pr).forEach(([n, v]) => { if (isSup(n)) sup += v; else if (isOfficer(n)) off += v; });
      return { name: s.name_ar, ratio: sup > 0 ? Math.round(off / sup) : null };
    });
    const supRatioContracted = siteRows.map((s) => {
      const rq = requiredBySiteRole[s.id] ?? {};
      let sup = 0, off = 0;
      Object.entries(rq).forEach(([n, v]) => { if (isSup(n)) sup += v.req; else if (isOfficer(n)) off += v.req; });
      return { name: s.name_ar, ratio: sup > 0 ? Math.round(off / sup) : null };
    });
    const supervision = { contracted: extremesOf(supRatioContracted), actual: extremesOf(supRatioActual) };

    const catLookup = (catLookupRes.data ?? []) as { id: string; name_ar: string }[];
    const incRows60 = (incRows60Res.data ?? []) as { id: string; category_id: string | null; category_free_text: string | null; created_at: string; status: string }[];
    const incLast30Rows = incRows60.filter((i) => i.created_at >= thirtyAgo);
    const typeMap: Record<string, number> = {};
    incLast30Rows.forEach((i) => {
      const label = catLookup.find((c) => c.id === i.category_id)?.name_ar || i.category_free_text || "غير مصنّف";
      typeMap[label] = (typeMap[label] ?? 0) + 1;
    });
    const incidentTypes = Object.entries(typeMap).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
    const escalatedCount = incRows60.filter((i) => i.status === "executive_review" || i.status === "sent").length;
    const escalatedPct = incRows60.length > 0 ? Math.round((escalatedCount / incRows60.length) * 100) : null;

    const EVENT_CAT_EN: Record<string, string> = {
      general: "General", daily_damaged: "Faults", client_complaints: "Complaints",
      lost_found: "Lost & Found", car_counter: "Car count", notable_achievements: "Achievements",
      units_under_finishing: "Units finishing", hse_training: "HSE training", training_sessions: "Training",
    };
    const evRows60 = (evRows60Res.data ?? []) as unknown as {
      id: string; counter_payload: Record<string, number> | null; created_at: string;
      ref_report_categories: { code: string; name_ar: string } | null;
      daily_reports: { site_id: string } | null;
    }[];
    const evLast30 = evRows60.filter((e) => e.created_at >= thirtyAgo);
    const eventsLast30 = evLast30.length;
    const eventsPrev30 = evRows60.length - eventsLast30;
    const evCatMap: Record<string, number> = {};
    let evCars = 0, evUnits = 0;
    const evSiteMap: Record<string, number> = {};
    evLast30.forEach((e) => {
      const code = e.ref_report_categories?.code;
      const label = code ? (EVENT_CAT_EN[code] ?? e.ref_report_categories?.name_ar ?? "Other") : "Uncategorized";
      evCatMap[label] = (evCatMap[label] ?? 0) + 1;
      const sum = Object.values(e.counter_payload ?? {}).reduce((s, v) => s + (v ?? 0), 0);
      if (code === "car_counter") evCars += sum;
      else if (code === "units_under_finishing") evUnits += sum;
      const sid = e.daily_reports?.site_id;
      if (sid) evSiteMap[sid] = (evSiteMap[sid] ?? 0) + 1;
    });
    const eventCategories = Object.entries(evCatMap).map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count);
    const eventCounters = { cars: evCars, units: evUnits };
    const eventSitesReporting = new Set(richEvents.map((e) => e.daily_reports?.site_id).filter(Boolean)).size;
    const eventTopSites = Object.entries(evSiteMap)
      .map(([id, count]) => ({ id, name: siteRows.find((s) => s.id === id)?.name_ar ?? id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const orgTree: InsightsData["orgTree"] = (() => {
      const byClient: Record<string, OrgSiteNode[]> = {};
      siteRows.forEach((s) => {
        const client = clientNameBySite[s.id] ?? "بدون عميل";
        const reqRoles = requiredBySiteRole[s.id] ?? {};
        const prRoles = presentBySiteRole[s.id] ?? {};
        const roleNames = Array.from(new Set([...Object.keys(reqRoles), ...Object.keys(prRoles)]));
        const roles = roleNames.map((n) => ({
          name: n, order: reqRoles[n]?.order ?? 999,
          required: reqRoles[n]?.req ?? 0, present: prRoles[n] ?? 0,
        })).sort((a, b) => a.order - b.order);
        const totReq = roles.reduce((x, r) => x + r.required, 0);
        const totPr = roles.reduce((x, r) => x + r.present, 0);
        if (!byClient[client]) byClient[client] = [];
        byClient[client].push({ id: s.id, name: s.name_ar, health: totReq > 0 ? Math.round((totPr / totReq) * 100) : 0, roles });
      });
      return Object.entries(byClient).map(([client, sites]) => ({ client, sites })).sort((a, b) => b.sites.length - a.sites.length);
    })();

    const soonStr = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);
    const todayStr = new Date().toISOString().slice(0, 10);

    let sitesNoGeo = 0;
    const siteGeo = siteRows.flatMap((s) => {
      const lat = s.geo_lat == null ? NaN : Number(s.geo_lat);
      const lng = s.geo_lng == null ? NaN : Number(s.geo_lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        sitesNoGeo += 1;
        return [];
      }
      const contracted = Object.values(requiredBySiteRole[s.id] ?? {}).reduce((x, r) => x + r.req, 0);
      return [{ id: s.id, name: s.name_ar, client: clientNameBySite[s.id] ?? null, lat, lng, contracted, photos: sitePhotosBySite[s.id] ?? [], logo: mapLogoBySite[s.id] ?? null, logoWhite: siteLogos[s.id]?.white ?? false }];
    });

    type CGAcc = { key: string; lcId: string | null; label: string; contractName: string | null; attachmentUrl: string | null; opcName: string | null; clients: Set<string>; siteNames: string[]; starts: string[]; ends: (string | null)[]; anyExpiring: boolean };
    const cgMap = new Map<string, CGAcc>();
    (activeContracts ?? []).forEach((c) => {
      const key = (c.logical_contract_id as string | null) ?? (c.id as string);
      const opcName = (c.operating_companies as unknown as { name_ar: string } | null)?.name_ar ?? null;
      const lcRow = c.logical_contracts as unknown as { name: string | null; attachment_url: string | null } | null;
      const contractName = lcRow?.name ?? null;
      let g = cgMap.get(key);
      if (!g) { g = { key, lcId: (c.logical_contract_id as string | null) ?? null, label: c.code as string, contractName, attachmentUrl: lcRow?.attachment_url ?? null, opcName, clients: new Set(), siteNames: [], starts: [], ends: [], anyExpiring: false }; cgMap.set(key, g); }
      const cn = clientNameBySite[c.site_id]; if (cn) g.clients.add(cn);
      g.siteNames.push(siteName(c.site_id));
      if (c.start_date) g.starts.push(c.start_date as string);
      g.ends.push((c.end_date as string | null) ?? null);
      if (c.end_date && c.end_date >= todayStr && c.end_date <= soonStr) g.anyExpiring = true;
    });
    const contractGroups = Array.from(cgMap.values()).map((g) => {
      const clientLabel = g.clients.size ? Array.from(g.clients).join(" · ") : null;
      return {
        key: g.key,
        label: g.label,
        contractName: g.contractName,
        client: clientLabel,
        opcName: g.opcName,
        siteNames: g.siteNames.sort((a, b) => a.localeCompare(b, "ar")),
        start: g.starts.length ? g.starts.slice().sort()[0] : null,
        end: g.ends.length && g.ends.every((e) => !!e) ? (g.ends.filter((e): e is string => !!e).sort().slice(-1)[0]) : null,
        expiringSoon: g.anyExpiring,
        attachmentUrl: g.attachmentUrl,
        lcId: g.lcId,
      };
    }).sort((a, b) => (a.client ?? "").localeCompare(b.client ?? "", "ar") || a.label.localeCompare(b.label));

    const seenRollup = new Set<string>();
    let contractedSiteCount = 0;
    siteRows.forEach((s) => {
      const cn = clientNameBySite[s.id];
      if (cn && rollupClientNames.has(cn)) {
        if (!seenRollup.has(cn)) { seenRollup.add(cn); contractedSiteCount += 1; }
      } else contractedSiteCount += 1;
    });

    insights = {
      contractsActive: contractGroups.length,
      contractGroups, contractedSiteCount, rollupClients: Array.from(rollupClientNames),
      contractsTrend, developerPartners, brandLogos, siteLogos, operatingCompanyCount, cities, sitesNoCity,
      companyContracted, companyDay, companyNight, companyRoles, supervision,
      incidentsLast30: inc30Res.count ?? 0,
      incidentsPrev30: incPrev30Res.count ?? 0,
      incidentTypes, escalatedPct, orgTree, siteGeo, sitesNoGeo,
      eventsLast30, eventsPrev30, eventCategories, eventCounters, eventSitesReporting, eventTopSites,
    };
    }

    return {
      sites: perSite, insights, execReviewCount: execReviewList.length,
      openIncidents: openRes.count ?? 0, eventsThisMonth: eventsRes.count ?? 0,
      presentTotal, contractedTotal, hero, reportByCategory, reportStatusBySite,
      weekTrend, supervisionRatio, totalRequiredByRoleAllSites,
      bestSiteName: bestSite ? `${bestSite.name} (${Math.round((bestSite.present / bestSite.required) * 100)}%)` : null,
      worstSiteName: worstSite ? `${worstSite.name} (${Math.round((worstSite.present / worstSite.required) * 100)}%)` : null,
      roleDeficit: Object.entries(roleDeficit)
        .map(([name, v]) => ({ name, required: v.required, present: v.present, order: v.order }))
        .sort((a, b) => a.order - b.order),
      queryOpenCount: queryOpenRes.count ?? 0,
      queryAnsweredCount: queryAnsweredRes.count ?? 0,
    };
  } catch (e) {
    console.error("[TmOpsHome] load error:", e);
    return null;
  }
}

export async function fetchMonthEvents(siteIds: string[], monthStr: string): Promise<Record<string, SiteEventItem[]>> {
  const supabase = createClient();
  const [y, m] = monthStr.split("-").map(Number);
  const start = `${monthStr}-01`;
  const end = `${monthStr}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
  const { data } = await supabase
    .from("daily_report_entries")
    .select(`id, description, created_at, ref_report_categories(name_ar), daily_reports!inner(operational_date, site_id), ${EVENT_META_SELECT}`)
    .gte("daily_reports.operational_date", start)
    .lte("daily_reports.operational_date", end)
    .order("created_at", { ascending: false });
  const rows = (data ?? []) as unknown as (EventMetaRow & {
    id: string; description: string | null;
    ref_report_categories: { name_ar: string | null } | null; daily_reports: { site_id: string } | null;
  })[];
  const mine = rows.filter((r) => siteIds.includes(r.daily_reports?.site_id ?? ""));
  const evIds = mine.map((r) => r.id);
  const photos = evIds.length
    ? ((await supabase.from("attachments").select("entity_id, file_url").eq("entity_type", "daily_report_entry").in("entity_id", evIds)).data ?? []) as { entity_id: string; file_url: string }[]
    : [];
  const out: Record<string, SiteEventItem[]> = {};
  siteIds.forEach((id) => { out[id] = []; });
  mine.forEach((r) => {
    const sid = r.daily_reports!.site_id;
    out[sid].push({
      id: r.id,
      description: r.description ?? "حدث بدون وصف",
      photos: photos.filter((p) => p.entity_id === r.id).map((p) => p.file_url),
      categoryLabel: r.ref_report_categories?.name_ar ?? "حدث",
      ...eventMeta(r),
    });
  });
  return out;
}

function GhostMark() {
  return (
    <span aria-hidden="true" className="absolute -bottom-12 -right-12 flex items-center gap-3 opacity-[0.10] pointer-events-none">
      <span className="w-56 h-56 rotate-45 rounded-3xl bg-brand-sky" />
      <span className="w-56 h-56 rotate-45 rounded-3xl bg-brand-lime" />
    </span>
  );
}

export default function TmOpsHome({ siteScope, attendanceOnly }: { siteScope?: string[] | null; attendanceOnly?: boolean } = {}) {
  const [data, setData] = useState<HomeDataV2 | null>(null);
  const [preview, setPreview] = useState<{ siteId: string; card: ExportData | null; attId?: string | null; attStatus?: string | null } | null>(null);
  const [approving, setApproving] = useState(false);
  const [incidentPreview, setIncidentPreview] = useState<{ siteId: string; siteName: string } | null>(null);
  const [eventPreview, setEventPreview] = useState<{ siteId: string; siteName: string } | null>(null);
  const [lightbox, setLightbox] = useState<{ photos: string[]; index: number } | null>(null);
  const [structurePreview, setStructurePreview] = useState<{ siteId: string; siteName: string } | null>(null);
  const [structureData, setStructureData] = useState<SiteBoth | null>(null);
  const [orgOpen, setOrgOpen] = useState(false);
  const [allScreensOpen, setAllScreensOpen] = useState(false);
  const { level, loading: levelLoading } = useMgmtLevel();
  const fullNavItems = useTopManagementFullNavItems();
  const tmMoreItems = levelLoading || level === "ceo" ? [] : fullNavItems;
  const [contractsOpen, setContractsOpen] = useState(false);
  const [contractFile, setContractFile] = useState<string | null>(null);
  const { has: hasCap } = useCapabilities();
  const [uploadedFiles, setUploadedFiles] = useState<Record<string, string>>({});
  const [uploadingLc, setUploadingLc] = useState<string | null>(null);
  const [uploadErr, setUploadErr] = useState("");
  async function uploadContractFor(lcId: string, file: File) {
    setUploadingLc(lcId); setUploadErr("");
    const { uploadContractAttachment } = await import("@/lib/utils/contractAttachment");
    const r = await uploadContractAttachment(createClient(), lcId, file);
    setUploadingLc(null);
    if (r.error || !r.url) { setUploadErr(r.error || "تعذّر رفع الملف"); return; }
    setUploadedFiles((m) => ({ ...m, [lcId]: r.url as string }));
  }
  const [sitesOpen, setSitesOpen] = useState(false);
  const [manpowerOpen, setManpowerOpen] = useState(false);
  const [excelSite, setExcelSite] = useState<{ id: string; name: string } | null>(null);
  const [foldedClients, setFoldedClients] = useState<Set<string>>(new Set());
  const toggleClientFold = useCallback((c: string) => {
    setFoldedClients((prev) => {
      const next = new Set(prev);
      if (next.has(c)) next.delete(c); else next.add(c);
      return next;
    });
  }, []);
  const { shift, date } = getOperationalContext();

  const [manpowerViewDate, setManpowerViewDate] = useState(date);
  const [manpowerViewLoading, setManpowerViewLoading] = useState(false);
  const manpowerDone = useDoneFlash(manpowerViewLoading);
  const [manpowerViewOverride, setManpowerViewOverride] = useState<{ presentTotal: number; companyRoles: InsightsData["companyRoles"] } | null>(null);
  useEffect(() => {
    if (!manpowerOpen) return;
    if (manpowerViewDate === date) { setManpowerViewOverride(null); return; }
    let cancelled = false;
    setManpowerViewLoading(true);
    loadHomeV2(shift, manpowerViewDate, siteScope, true).then((d) => {
      if (cancelled || !d?.insights) return;
      setManpowerViewOverride({ presentTotal: d.presentTotal, companyRoles: d.insights.companyRoles });
    }).finally(() => { if (!cancelled) setManpowerViewLoading(false); });
    return () => { cancelled = true; };
  }, [manpowerOpen, manpowerViewDate, date, shift, siteScope]);

  const [queryCounts, setQueryCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (attendanceOnly) return;
    fetchOpenQueryCounts(createClient()).then(setQueryCounts);
  }, [attendanceOnly]);

  function openStructure(siteId: string, siteName: string) {
    setStructurePreview({ siteId, siteName });
    setStructureData(null);
    fetchSiteBoth(createClient(), siteId).then(setStructureData);
  }

  const { headerH, navH } = useHeaderHeight();

  const brandRef = useRef<HTMLDivElement>(null);
  const [brandH, setBrandH] = useState(60);
  useLayoutEffect(() => {
    if (attendanceOnly) return;
    const measure = () => { if (brandRef.current) setBrandH(brandRef.current.getBoundingClientRect().height); };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [attendanceOnly]);
  const impOffset = useImpersonationOffset();
  const impH = attendanceOnly ? 0 : impOffset;
  const topH = (attendanceOnly ? headerH : brandH) + impH;

  const scrollRef = useRef<HTMLDivElement>(null);

  const [activePanel, setActivePanel] = useState(0);
  const goToPanel = useCallback((idx: number) => {
    const c = scrollRef.current;
    if (c) c.scrollTo({ top: c.clientHeight * idx });
    setActivePanel(idx);
  }, []);
  const goToInsights = useCallback(() => goToPanel(0), [goToPanel]);
  const goToAttendance = useCallback(() => goToPanel(1), [goToPanel]);
  const goToIncidents = useCallback(() => goToPanel(2), [goToPanel]);
  const goToEventsModule = useCallback(() => goToPanel(3), [goToPanel]);
  const goToReport = useCallback(() => goToPanel(4), [goToPanel]);
  const { can: canDo } = useScreenAccess();

  const [attViewDate, setAttViewDate] = useState(date);
  const attDateInputRef = useRef<HTMLInputElement>(null);
  const eventsMonthInputRef = useRef<HTMLInputElement>(null);
  const manpowerDateInputRef = useRef<HTMLInputElement>(null);
  const [attViewShift, setAttViewShift] = useState<"day" | "night">(shift);
  const [dayAtt, setDayAtt] = useState<DayAtt | null>(null);
  const [dayLoading, setDayLoading] = useState(false);
  const dayDone = useDoneFlash(dayLoading);
  useEffect(() => {
    if (!data || (attViewDate === date && attViewShift === shift)) { setDayAtt(null); setDayLoading(false); return; }
    let cancelled = false;
    setDayLoading(true);
    fetchDayAttendance(data.sites.map((s) => s.id), attViewDate, attViewShift)
      .then((m) => { if (!cancelled) setDayAtt(m); })
      .finally(() => { if (!cancelled) setDayLoading(false); });
    return () => { cancelled = true; };
  }, [attViewDate, date, attViewShift, shift, data]);

  const curMonth = date.slice(0, 7);
  const [eventsMonth, setEventsMonth] = useState(curMonth);
  const [monthEvents, setMonthEvents] = useState<Record<string, SiteEventItem[]> | null>(null);
  const [monthLoading, setMonthLoading] = useState(false);
  const monthDone = useDoneFlash(monthLoading);
  useEffect(() => {
    if (!data || eventsMonth === curMonth) { setMonthEvents(null); setMonthLoading(false); return; }
    let cancelled = false;
    setMonthLoading(true);
    fetchMonthEvents(data.sites.map((s) => s.id), eventsMonth)
      .then((m) => { if (!cancelled) setMonthEvents(m); })
      .finally(() => { if (!cancelled) setMonthLoading(false); });
    return () => { cancelled = true; };
  }, [eventsMonth, curMonth, data]);

  function openPreview(siteId: string, siteName: string) {
    setPreview({ siteId, card: null });
    fetchSiteAttendanceCard(siteId, siteName, attViewShift, attViewDate).then((r) =>
      setPreview({ siteId, card: r.card, attId: r.attId, attStatus: r.attStatus }));
  }

  function openGroupPreview(groupKey: string, groupLabel: string, groupSiteIds: string[]) {
    setPreview({ siteId: groupKey, card: null });
    fetchCombinedAttendanceCard(groupLabel, groupSiteIds, attViewShift, attViewDate).then((r) =>
      setPreview({ siteId: groupKey, card: r.card, attId: null, attStatus: null }));
  }

  async function approveFromPreview(approve: boolean) {
    if (!preview?.attId || approving) return;
    setApproving(true);
    const supabase = createClient();
    if (approve) {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      await supabase.from("attendance")
        .update({ status: "approved", approved_by: me?.id ?? null, updated_at: new Date().toISOString() })
        .eq("id", preview.attId);
    } else {
      await supabase.from("attendance")
        .update({ status: "draft", approved_by: null, updated_at: new Date().toISOString() })
        .eq("id", preview.attId);
    }
    setApproving(false);
    setPreview(null);
    reload();
  }

  const scopeKey = (siteScope ?? []).join(",");
  const reload = useCallback(() => {
    return loadHomeV2(shift, date, siteScope, !attendanceOnly).then((d) => { if (d) setData(d); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift, date, scopeKey, attendanceOnly]);

  useEffect(() => { reload(); }, [reload]);
  useLiveRefresh({
    name: "tm-ops-home",
    tables: attendanceOnly
      ? ["attendance"]
      : ["attendance", "incidents", "daily_report_entries", "attachments", "exec_queries", "monthly_reports"],
    debounceMs: 1200,
    onRefresh: () => reload(),
  });

  if (!data) {
    return (
      <div className="space-y-3 animate-pulse" dir="rtl">
        <div className="h-16 bg-brand-100/70 rounded-2xl" />
        <div className="h-40 bg-brand-100/50 rounded-2xl" />
        <div className="h-24 bg-brand-100/40 rounded-2xl" />
      </div>
    );
  }

  const overallRequired = Object.values(data.totalRequiredByRoleAllSites).reduce((s, v) => s + v, 0);
  const incidentSites = [...data.sites].sort((a, b) => {
    const aTop = a.incidentsList[0], bTop = b.incidentsList[0];
    const aExec = aTop?.needsApproval ? 1 : 0, bExec = bTop?.needsApproval ? 1 : 0;
    if (aExec !== bExec) return bExec - aExec;
    const aRank = aTop?.severityRank ?? 0, bRank = bTop?.severityRank ?? 0;
    if (aRank !== bRank) return bRank - aRank;
    return b.incidentsList.length - a.incidentsList.length;
  });
  const eventSites = [...data.sites].sort((a, b) => b.eventsList.length - a.eventsList.length);

  const attendanceGroups = (() => {
    const by: Record<string, typeof data.sites> = {};
    data.sites.forEach((s) => {
      const c = s.clientName ?? "No client";
      (by[c] ||= []).push(s);
    });
    return Object.entries(by)
      .map(([client, sites]) => ({ client, sites }))
      .sort((a, b) => (a.client === "No client" ? 1 : b.client === "No client" ? -1 : b.sites.length - a.sites.length));
  })();

  function attClientBadge(client: string | null) {
    const partner = client ? data?.insights?.developerPartners.find((p) => p.name === client) : undefined;
    if (!partner?.logo) return null;
    return (
      <div key={`badge-${partner.name}`} className="w-10 h-7 shrink-0 flex items-center justify-center">
        <EqualLogo
          src={partner.logo}
          alt={partner.name}
          area={800}
          maxW={40}
          maxH={26}
          className={partner.logoDark ? "" : "brightness-0 invert"}
        />
      </div>
    );
  }

  function attSiteBadge(siteId: string, client: string | null) {
    const own = data?.insights?.siteLogos?.[siteId] ?? null;
    if (!own) return null;
    const logo = own.url;
    return (
      <div key={`sbadge-${siteId}`} className="w-10 h-7 shrink-0 flex items-center justify-center">
        <EqualLogo
          src={logo}
          alt=""
          area={800}
          maxW={40}
          maxH={26}
          className={logoClass(own.white, "dark")}
        />
      </div>
    );
  }

  function renderAttSiteRow(s: SiteHealth, standalone = true) {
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
            {standalone ? attClientBadge(s.clientName) : attSiteBadge(s.id, s.clientName)}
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
                onClick={() => openStructure(s.id, s.name)}
                aria-label={`Org structure ${s.name}`}
                className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0"
              >
                <Network size={14} />
              </button>
              <button
                type="button"
                onClick={() => setExcelSite({ id: s.id, name: s.name })}
                aria-label={`Monthly sheet ${s.name}`}
                className="flex items-center justify-center active:scale-90 transition-transform shrink-0"
              >
                <ExcelIcon size={24} />
              </button>
              {!attendanceOnly && (
                <QueryBadge module="attendance" siteId={s.id} contextLabel={`تمام ${s.name}`} count={queryCounts[queryKey("attendance", s.id, "site")] ?? 0} />
              )}
              <button
                type="button"
                onClick={() => openPreview(s.id, s.name)}
                aria-label={`View card ${s.name}`}
                className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0"
              >
                <Eye size={14} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30">
      {!attendanceOnly && (
        <div
          ref={brandRef}
          dir="rtl"
          className="fixed inset-x-0 z-40 px-5 flex items-center justify-between"
          style={{
            top: impH,
            paddingTop: "calc(env(safe-area-inset-top) + 9px)",
            paddingBottom: 20,
            background: "linear-gradient(180deg,rgba(15,20,36,0.95),rgba(15,20,36,0.55) 60%,transparent)",
          }}
        >
          <img src="/eltizam-logo-white.svg" alt="Eltizam" className="h-9 w-auto object-contain opacity-90" />
          <div dir="rtl" className="flex items-center gap-2">
            <div dir="ltr">
              <p className="text-[15px] text-white leading-tight" style={{ fontWeight: 500 }}>Eltizam Egypt</p>
              <div className="flex items-center gap-1.5 mt-0.5 h-3">
                <p className="text-[10px] text-white/50 tracking-wide leading-none">SECURITY MANAGEMENT</p>
                <DashHeaderUser />
              </div>
            </div>
            {tmMoreItems.length > 0 && (
              <button
                onClick={() => setAllScreensOpen(true)}
                aria-label="جميع الشاشات"
                className="w-4 h-[18px] flex items-center justify-center text-white/70 hover:text-white transition-colors shrink-0"
              >
                <Menu size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      <div ref={scrollRef} dir="rtl" className="h-dvh overflow-hidden">
      {!attendanceOnly && data.insights && (
        <InsightsPanel
          data={data}
          shift={shift}
          overallRequired={overallRequired}
          topH={topH}
          navH={navH}
          onOrgOpen={() => setOrgOpen(true)}
          onContractsOpen={() => setContractsOpen(true)}
          onSitesOpen={() => setSitesOpen(true)}
          onManpowerOpen={() => { setManpowerViewDate(date); setManpowerViewOverride(null); setManpowerOpen(true); }}
          onGoToAttendance={canDo("insights.panel_attendance") ? goToAttendance : undefined}
          onGoToIncidents={canDo("insights.panel_incidents") ? goToIncidents : undefined}
          onGoToEventsModule={canDo("insights.panel_events") ? goToEventsModule : undefined}
          onGoToReport={canDo("insights.panel_report") ? goToReport : undefined}
          onEventPreview={setEventPreview}
        />
      )}

      <section
        dir="ltr"
        className="h-dvh snap-start overflow-hidden relative flex flex-col"
        style={{ background: attendanceOnly
          ? "linear-gradient(180deg, #7EC6EE 0%, #13182B 14%, #13182B 100%)"
          : "linear-gradient(165deg,#0f1424,#1c3350 42%,#1b3b3a 78%,#13182B)" }}
      >
        <GhostMark />
        <div className="relative px-5 pb-1.5 shrink-0 flex items-center justify-between gap-2" style={{ paddingTop: topH + 8 }}>
          <p className={`text-[24px] font-extrabold leading-none tracking-tight shrink-0 ${attendanceOnly ? "text-white" : "text-white"}`}>
            Attendance
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                aria-label="اختر تاريخ التمام"
                className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                  attViewDate === date ? "bg-white/90 text-brand-900" : "bg-brand-lime text-brand-900"
                }`}
              >
                <PickerIcon loading={dayLoading} done={dayDone} />
                {new Date(attViewDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
              </button>
              <input
                ref={attDateInputRef}
                type="date"
                value={attViewDate}
                max={date}
                onChange={(e) => { if (e.target.value) setAttViewDate(e.target.value); }}
                onClick={(e) => openNativePicker(e.currentTarget)}
                aria-label="اختر تاريخ التمام"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
            {attViewDate !== date && (
              <button
                type="button"
                onClick={() => setAttViewDate(date)}
                aria-label="رجوع لليوم"
                className="text-[10px] font-bold w-6 h-6 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0 active:scale-90"
              >
                <X size={12} strokeWidth={3} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAttViewShift((p) => (p === "day" ? "night" : "day"))}
              className={`text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap active:scale-90 transition-colors shrink-0 ${
                attViewShift === shift ? "bg-white/10 text-white/75 border border-white/10" : "bg-brand-lime text-brand-900"
              }`}
            >
              {attViewShift === "day" ? "Day shift" : "Night shift"}
            </button>
          </div>
        </div>

        <div className={`relative flex-1 px-4 overflow-y-auto space-y-3 transition-opacity duration-200 ${dayLoading ? "opacity-40 pointer-events-none" : ""}`} style={{ paddingBottom: navH + 16 + 140 }}>
          {attendanceGroups.map((g) => {
            if (g.sites.length === 1) return renderAttSiteRow(g.sites[0]);

            const isOpen = foldedClients.has(g.client);
            const todayNums = g.sites.map((s) => {
              const dv = dayAtt?.[s.id];
              return { present: dv ? dv.present : s.present, required: dv ? dv.required : s.required, status: dv ? dv.status : s.status };
            });
            const groupReq = todayNums.reduce((sum, n) => sum + n.required, 0);
            const groupPres = todayNums.reduce((sum, n) => sum + n.present, 0);
            const groupTodayPct = groupReq > 0 ? Math.round((groupPres / groupReq) * 100) : null;
            const gApproved = todayNums.filter((n) => n.status === "approved").length;
            const groupMonthlyPresent = g.sites.reduce((sum, s) => sum + s.monthlyPresent, 0);
            const groupMonthlyFull = g.sites.reduce((sum, s) => sum + s.monthlyFull, 0);
            const groupMonthlyPct = groupMonthlyFull > 0 ? Math.round((groupMonthlyPresent / groupMonthlyFull) * 100) : null;
            return (
              <div key={g.client} className="rounded-2xl bg-white/[0.05] overflow-hidden">
                <div className="relative p-3">
                  <div className="flex items-start gap-2">
                    {attClientBadge(g.client)}
                    <div className="min-w-0 flex-1">
                      <span className="block text-[13px] font-extrabold text-white truncate">{g.client}</span>
                      <span className="block text-[8.5px] font-bold uppercase tracking-wide mt-0.5 text-white/40">
                        {g.sites.length} sites combined · {gApproved}/{g.sites.length} approved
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
                        onClick={() => openGroupPreview(g.client, g.client, g.sites.map((s) => s.id))}
                        aria-label={`Combined card ${g.client}`}
                        className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleClientFold(g.client)}
                        aria-label={isOpen ? "قفل تفاصيل المواقع" : "تفاصيل كل موقع لوحده"}
                        className="w-7 h-7 rounded-full bg-white/15 text-white flex items-center justify-center active:scale-90 transition-all shrink-0"
                      >
                        <ChevronRight size={14} className={`transition-transform ${isOpen ? "-rotate-90" : "rotate-90"}`} />
                      </button>
                    </div>
                  </div>
                </div>
                {isOpen && <div className="px-2 pb-2 space-y-2 border-t border-white/[0.06] pt-2">{g.sites.map((s) => renderAttSiteRow(s, false))}</div>}
              </div>
            );
          })}
        </div>
      </section>

      {!attendanceOnly && <>
      <section
        dir="ltr"
        className="h-dvh snap-start overflow-hidden relative flex flex-col"
        style={{ background: "linear-gradient(180deg, #F0A0A0 0%, #DC2626 22%, #13182B 55%, #13182B 100%)" }}
      >
        <GhostMark />
        <div className="relative px-5 pb-2 shrink-0 flex items-center justify-between gap-2" style={{ paddingTop: topH + 8 }}>
          <p className="text-[24px] font-extrabold text-white leading-none tracking-tight shrink-0">
            Incidents
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap bg-white/90 text-red-700">
              {data.openIncidents} open
            </span>
            <span className="text-[13px] font-bold text-white/70 whitespace-nowrap">
              {new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}
            </span>
          </div>
        </div>

        <div className="relative flex-1 px-5 py-2 space-y-1 overflow-y-auto" style={{ paddingBottom: navH + 12 + 140 }}>
          {incidentSites.map((s) => {
            const top = s.incidentsList[0];
            const quiet = s.incidentsList.length === 0;
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 py-2 border-b border-white/10 last:border-0">
                <div className="flex items-center gap-3 min-w-0">
                  {top?.photo ? (
                    <Image src={top.photo} alt="" width={36} height={36} className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/20" />
                  ) : (
                    <span className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center ${quiet ? "bg-white/5" : ""}`}
                      style={!quiet ? { backgroundColor: `${top.severityHex}33` } : undefined}>
                      {!quiet && <AlertTriangle size={15} style={{ color: top.severityHex }} />}
                    </span>
                  )}
                  <span className={`text-[17px] font-bold truncate ${quiet ? "text-white/40" : "text-white/90"}`}>{s.name}</span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <QueryBadge module="incidents" siteId={s.id} contextLabel={`حوادث ${s.name}`} count={queryCounts[queryKey("incidents", s.id, "site")] ?? 0} />
                  {!quiet && (
                    <button
                      onClick={() => setIncidentPreview({ siteId: s.id, siteName: s.name })}
                      aria-label={`عرض حوادث ${s.name}`}
                      className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white hover:text-red-700 active:scale-90 transition-all shrink-0"
                    >
                      <Eye size={20} />
                    </button>
                  )}
                  <span
                    className={`text-[17px] font-extrabold ${quiet ? "text-white/15" : ""}`}
                    style={!quiet ? { color: top.severityHex } : undefined}
                  >
                    {s.incidentsList.length}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section
        dir="ltr"
        className="h-dvh snap-start overflow-hidden relative flex flex-col"
        style={{ background: "linear-gradient(165deg,#0f1424,#1c3350 42%,#1b3b3a 78%,#13182B)" }}
      >
        <GhostMark />
        <div className="relative px-5 pb-1.5 shrink-0 flex items-center justify-between gap-2" style={{ paddingTop: topH + 8 }}>
          <p className="text-[24px] font-extrabold text-white leading-none tracking-tight shrink-0">
            Events
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            {eventsMonth !== curMonth && (
              <button
                type="button"
                onClick={() => setEventsMonth(curMonth)}
                aria-label="رجوع للشهر الحالي"
                className="w-6 h-6 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0 active:scale-90"
              >
                <X size={12} strokeWidth={3} />
              </button>
            )}
            <div className="relative">
              <button
                type="button"
                aria-label="اختر شهر الأحداث"
                className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                  eventsMonth === curMonth ? "bg-white/90 text-brand-900" : "bg-brand-lime text-brand-900"
                }`}
              >
                <PickerIcon loading={monthLoading} done={monthDone} />
                {(monthEvents ? Object.values(monthEvents).reduce((n, a) => n + a.length, 0) : data.eventsThisMonth)}
                {" "}
                {eventsMonth === curMonth ? "this month" : new Date(eventsMonth + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "2-digit" })}
              </button>
              <input
                ref={eventsMonthInputRef}
                type="month"
                value={eventsMonth}
                max={curMonth}
                onChange={(e) => { if (e.target.value) setEventsMonth(e.target.value); }}
                onClick={(e) => openNativePicker(e.currentTarget)}
                aria-label="اختر شهر الأحداث"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className={`relative flex-1 px-4 overflow-y-auto space-y-2 transition-opacity duration-200 ${monthLoading ? "opacity-40 pointer-events-none" : ""}`} style={{ paddingBottom: navH + 16 + 140 }}>
          {eventSites.map((sBase) => {
            const s = { ...sBase, eventsList: monthEvents?.[sBase.id] ?? sBase.eventsList };
            const top = s.eventsList[0];
            const quiet = s.eventsList.length === 0;
            return (
              <div key={s.id} className={`flex items-center justify-between gap-2 rounded-2xl p-3 ${quiet ? "bg-white/[0.03]" : "bg-white/[0.05]"}`}>
                <div className="flex items-center gap-3 min-w-0">
                  {top?.photos[0] ? (
                    <Image src={top.photos[0]} alt="" width={36} height={36} className="w-9 h-9 rounded-full object-cover shrink-0 border border-white/20" />
                  ) : (
                    <span className={`w-9 h-9 rounded-full shrink-0 ${quiet ? "bg-white/5" : "bg-white/15"}`} />
                  )}
                  <span className={`text-[14px] font-extrabold truncate ${quiet ? "text-white/40" : "text-white"}`}>{s.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <QueryBadge module="events" siteId={s.id} contextLabel={`أحداث ${s.name}`} count={queryCounts[queryKey("events", s.id, "site")] ?? 0} />
                  {!quiet && (
                    <button
                      onClick={() => setEventPreview({ siteId: s.id, siteName: s.name })}
                      aria-label={`View events ${s.name}`}
                      className="w-8 h-8 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-brand-lime hover:text-brand-900 active:scale-90 transition-all shrink-0"
                    >
                      <Eye size={16} />
                    </button>
                  )}
                  <span className={`text-[15px] font-extrabold w-5 text-right ${quiet ? "text-white/15" : "text-brand-lime"}`}>{s.eventsList.length}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section
        dir="ltr"
        className="h-dvh snap-start overflow-hidden relative flex flex-col"
        style={{ background: "linear-gradient(180deg, #7EC6EE 0%, #CEDA51 22%, #13182B 55%, #13182B 100%)" }}
      >
        <GhostMark />
        <div className="relative px-5 pb-2 shrink-0 flex items-center justify-between gap-2" style={{ paddingTop: topH + 8 }}>
          <p className="text-[24px] font-extrabold text-brand-900 leading-none tracking-tight shrink-0">
            Report
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap bg-brand-900/85 text-white">
              sent to client
            </span>
          </div>
        </div>

        <div className="relative flex-1 px-5 py-2 space-y-1" style={{ paddingBottom: navH + 12 }}>
          {data.sites.map((s) => {
            const sent = data.reportStatusBySite[s.id]?.status === "sent";
            return (
              <div key={s.id} className="flex items-center justify-between gap-2 py-2 border-b border-white/10 last:border-0">
                <span className="text-[17px] font-bold text-white/90 truncate">{s.name}</span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <QueryBadge module="report" siteId={s.id} contextLabel={`تقرير ${s.name}`} count={queryCounts[queryKey("report", s.id, "site")] ?? 0} />
                  {sent
                    ? <span className="w-3.5 h-3.5 rounded-full bg-brand-lime shrink-0" />
                    : <span className="w-3.5 h-3.5 rounded-full border-2 border-white/20 shrink-0" />}
                </div>
              </div>
            );
          })}
        </div>
      </section>
      </>}
      </div>

      {!attendanceOnly && activePanel > 0 && (
        <button
          type="button"
          onClick={goToInsights}
          aria-label="رجوع للوحة Insights"
          className="fixed z-40 flex items-center gap-1.5 rounded-full bg-brand-900/90 text-white text-[12px] font-bold pl-3 pr-3.5 py-2.5 shadow-[0_8px_24px_-6px_rgba(0,0,0,0.5)] border border-white/15 backdrop-blur-md active:scale-90 transition-transform"
          style={{ left: 16, bottom: "calc(1rem + env(safe-area-inset-bottom) + 60px)" }}
        >
          <ChevronRight size={15} strokeWidth={2.75} className="-rotate-90" />
          Insights
        </button>
      )}

      {preview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-5" onClick={() => setPreview(null)}>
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
            {preview.card ? (
              <AttendanceCardVisual data={preview.card} />
            ) : (
              <div className="bg-brand-900 rounded-2xl h-64 flex items-center justify-center animate-pulse">
                <span className="text-white/40 text-[12px]">جاري التحميل…</span>
              </div>
            )}
            {siteScope && siteScope.length > 0 && preview.attStatus === "submitted" && (
              <div className="mt-2 flex gap-2" dir="rtl">
                <button
                  onClick={() => approveFromPreview(true)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  <Check size={16} strokeWidth={3} /> اعتماد
                </button>
                <button
                  onClick={() => approveFromPreview(false)}
                  disabled={approving}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 text-white text-[13px] font-bold py-3 active:scale-95 transition-transform disabled:opacity-50"
                >
                  ☉ رجّع لشركة التشغيل
                </button>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {incidentPreview && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-5" onClick={() => setIncidentPreview(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="relative w-full max-w-[340px] max-h-[80vh] overflow-y-auto overflow-x-hidden rounded-2xl bg-brand-900 space-y-2 p-2" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 z-10 -mx-2 -mt-2 mb-1 flex items-center justify-between px-3 py-2 bg-brand-900/95 backdrop-blur-sm rounded-t-2xl">
              <p className="text-[11px] font-bold text-white/60">{incidentPreview.siteName}</p>
              <button
                onClick={() => setIncidentPreview(null)}
                aria-label="إغلاق"
                className="w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center shadow-lg hover:bg-red-700 transition-colors shrink-0"
              >
                <X size={14} strokeWidth={3} />
              </button>
            </div>
            {data.sites.find((s) => s.id === incidentPreview.siteId)?.incidentsList.map((inc) => (
              <div key={inc.id} className="relative rounded-xl overflow-hidden bg-black h-40 flex flex-col justify-end p-3">
                {inc.photo ? (
                  <Image src={inc.photo} alt="" fill sizes="340px" className="object-cover opacity-60" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center opacity-20"><ImageOff size={28} className="text-white" /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
                <div className="relative">
                  <div className="flex items-center gap-1.5 mb-1">
                    {inc.severityLabel !== "لم تُحدد بعد" && (
                      <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full" style={{ color: inc.severityHex, backgroundColor: `${inc.severityHex}33` }}>{inc.severityLabel}</span>
                    )}
                    {inc.needsApproval && <span className="text-[8px] font-bold text-white bg-red-600 px-1.5 py-0.5 rounded-full">بانتظار اعتمادك</span>}
                    {inc.closed && <span className="text-[8px] font-bold text-white/70 bg-white/10 px-1.5 py-0.5 rounded-full">مقفول</span>}
                  </div>
                  <p className="text-[11px] font-bold text-white leading-snug line-clamp-2">{inc.description}</p>
                  <p className="text-[8.5px] text-white/50 mt-0.5" dir="ltr">{inc.code}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {eventPreview && (
        <EventSitePreviewModal
          siteName={eventPreview.siteName}
          events={monthEvents?.[eventPreview.siteId] ?? data.sites.find((s) => s.id === eventPreview.siteId)?.eventsList ?? []}
          monthLabel={eventsMonth === curMonth ? "this month" : new Date(eventsMonth + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
          onClose={() => setEventPreview(null)}
          onPhotoClick={(photos, index) => setLightbox({ photos, index })}
        />
      )}

      {lightbox && (
        <div className="fixed inset-0 z-[1100] bg-black/95 flex items-center justify-center" onClick={() => setLightbox(null)}>
          <button aria-label="إغلاق" className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center z-10" onClick={() => setLightbox(null)}>
            <X size={18} strokeWidth={2.5} />
          </button>
          <img src={lightbox.photos[lightbox.index]} alt="" className="max-w-full max-h-full object-contain" />
          {lightbox.photos.length > 1 && (
            <div className="absolute bottom-6 left-0 right-0 flex items-center justify-center gap-1.5">
              {lightbox.photos.map((_, i) => (
                <button
                  key={i}
                  onClick={(e) => { e.stopPropagation(); setLightbox({ photos: lightbox.photos, index: i }); }}
                  className={`rounded-full transition-all ${i === lightbox.index ? "w-5 h-1.5 bg-white" : "w-1.5 h-1.5 bg-white/40"}`}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {structurePreview && (
        <OrgStructurePopup siteName={structurePreview.siteName} siteId={structurePreview.siteId} data={structureData} onClose={() => setStructurePreview(null)} />
      )}

      {orgOpen && data.insights && (
        <CompanyOrgDrawer tree={data.insights.orgTree} onClose={() => setOrgOpen(false)} onSiteOpen={openStructure} />
      )}

      <AllScreensSheet items={tmMoreItems} open={allScreensOpen} onClose={() => setAllScreensOpen(false)} />

      {excelSite && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" dir="ltr">
          <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setExcelSite(null)} />
          <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-brand-900 rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
              <p className="text-[15px] font-extrabold text-white truncate">{excelSite.name} · Monthly sheet</p>
              <button onClick={() => setExcelSite(null)} className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center transition-all shrink-0">
                <X size={15} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              <SiteMonthlySheet
                role="tm"
                variant="compact"
                externalSites={[{ id: excelSite.id, name: excelSite.name }]}
                externalSiteId={excelSite.id}
              />
            </div>
          </div>
        </div>
      )}

      {manpowerOpen && data.insights && (() => {
        const ins = data.insights;
        const isDay = shift === "day";
        const shiftContracted = isDay ? ins.companyDay : ins.companyNight;
        const presentTotal = manpowerViewOverride?.presentTotal ?? data.presentTotal;
        const companyRoles = manpowerViewOverride?.companyRoles ?? ins.companyRoles;
        const pct = shiftContracted > 0 ? Math.round((presentTotal / shiftContracted) * 100) : null;
        return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" dir="ltr">
          <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setManpowerOpen(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] flex flex-col bg-brand-900 rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
              <p className="text-[16px] font-extrabold text-white">Present · by role</p>
              <div className="flex items-center gap-1.5">
                <div className="relative">
                  <button
                    type="button"
                    aria-label="اختر يوم"
                    className={`flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${
                      manpowerViewDate === date ? "bg-white/10 text-white/75 border border-white/10" : "bg-brand-lime text-brand-900"
                    }`}
                  >
                    <PickerIcon loading={manpowerViewLoading} done={manpowerDone} />
                    {new Date(manpowerViewDate + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </button>
                  <input
                    ref={manpowerDateInputRef}
                    type="date"
                    value={manpowerViewDate}
                    max={date}
                    onChange={(e) => { if (e.target.value) setManpowerViewDate(e.target.value); }}
                    onClick={(e) => openNativePicker(e.currentTarget)}
                    aria-label="اختر يوم"
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                </div>
                {manpowerViewDate !== date && (
                  <button type="button" onClick={() => setManpowerViewDate(date)} aria-label="رجوع لليوم"
                    className="text-[10px] font-bold w-6 h-6 rounded-full bg-white/15 text-white flex items-center justify-center shrink-0 active:scale-90">
                    <X size={12} strokeWidth={3} />
                  </button>
                )}
                <button onClick={() => setManpowerOpen(false)} className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center transition-all shrink-0">
                  <X size={15} className="text-white" strokeWidth={2.5} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-2xl bg-white/[0.06] p-3">
                <p className="text-[10px] text-white/45 mb-1">Present vs contracted · {isDay ? "Day" : "Night"} shift</p>
                <p className="text-[22px] font-extrabold text-white leading-none">
                  {manpowerViewLoading ? "…" : (
                    <>
                      {presentTotal} <span className="text-white/40 text-[14px]">/ {shiftContracted}</span>
                      {pct !== null && <span className="text-brand-lime text-[14px]"> · {pct}%</span>}
                    </>
                  )}
                </p>
              </div>

              <div className={`space-y-1.5 ${manpowerViewLoading ? "opacity-40" : ""}`}>
                {companyRoles.filter((r) => (isDay ? r.day : r.night) > 0).map((r) => {
                  const c = isDay ? r.day : r.night;
                  const rp = Math.min(100, Math.round((r.present / c) * 100));
                  return (
                    <div key={r.name} className="flex items-center gap-2 text-[11px]">
                      <span className="text-white/70 w-24 shrink-0 truncate">{r.name}</span>
                      <span className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <span className={`block h-full rounded-full ${rp >= 90 ? "bg-brand-lime" : rp >= 60 ? "bg-amber-400" : "bg-red-400"}`} style={{ width: `${Math.max(rp, 3)}%` }} />
                      </span>
                      <span className={`w-9 text-right shrink-0 font-bold ${rp >= 90 ? "text-brand-lime" : rp >= 60 ? "text-amber-300" : "text-red-300"}`}>{rp}%</span>
                      <span className="text-white/40 w-12 text-right shrink-0 text-[10px]">{r.present}/{c}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {sitesOpen && data.insights && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" dir="ltr">
          <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setSitesOpen(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] flex flex-col bg-brand-900 rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
              <p className="text-[16px] font-extrabold text-white">Sites</p>
              <button
                onClick={() => setSitesOpen(false)}
                className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center transition-all"
              >
                <X size={15} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {(() => {
                const ins = data.insights!;
                const tree = ins.orgTree;
                const brandOwner = ins.brandLogos.length === 0 ? -1 : tree
                  .map((c) => ins.brandLogos.filter((b) => c.sites.some((s) => s.name.toLowerCase().includes(b.name.toLowerCase().split(" ")[0]))).length)
                  .reduce((best, n, i, arr) => (n > arr[best] ? i : best), 0);
                const secMap = new Map<string, Set<string>>();
                ins.contractGroups.forEach((g) => {
                  if (!g.opcName) return;
                  if (!secMap.has(g.opcName)) secMap.set(g.opcName, new Set());
                  g.siteNames.forEach((n) => secMap.get(g.opcName!)!.add(n));
                });
                const secCompanies = Array.from(secMap.entries())
                  .map(([name, set]) => ({ name, sites: Array.from(set) }))
                  .sort((a, b) => b.sites.length - a.sites.length);
                return (
                  <>
                    <div>
                      <div className="flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[10px] font-bold text-white/45 uppercase tracking-wider">Sites</p>
                          <p className="text-[44px] font-black text-brand-lime leading-none mt-1">{ins.contractedSiteCount}</p>
                        </div>
                        <div className="text-right pb-1">
                          <p className="text-[12px] font-bold text-white">{tree.length} clients</p>
                          <p className="text-[10.5px] text-white/45 mt-0.5">{ins.operatingCompanyCount} security companies</p>
                        </div>
                      </div>
                      <div className="mt-3 flex h-7 rounded-full overflow-hidden gap-0.5">
                        {tree.map((c, i) => (
                          <span
                            key={c.client}
                            className="flex items-center justify-center px-2 min-w-0"
                            style={{ flex: `${Math.max(c.sites.length, 2.4)} 1 0%`, background: clientColorAt(i) }}
                          >
                            <span dir="auto" className="text-[9.5px] font-extrabold text-brand-900 truncate">{c.client}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {tree.map((c, i) => {
                      const color = clientColorAt(i);
                      const partner = ins.developerPartners.find((p) => p.name === c.client);
                      return (
                        <div key={c.client} className="rounded-2xl border p-3.5" style={{ borderColor: `${color}88` }}>
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0 flex items-center h-8">
                              {partner?.logo ? (
                                <EqualLogo
                                  src={partner.logo}
                                  alt={c.client}
                                  area={2000}
                                  maxW={96}
                                  maxH={38}
                                  className={partner.logoDark ? "" : "brightness-0 invert"}
                                />
                              ) : (
                                <p className="text-[13px] font-extrabold text-white truncate">{c.client}</p>
                              )}
                            </div>
                            <div className="flex items-baseline gap-1 shrink-0">
                              <span className="text-[26px] font-black leading-none" style={{ color }}>{c.sites.length}</span>
                              <span className="text-[10px] font-bold text-white/45">{c.sites.length === 1 ? "site" : "sites"}</span>
                            </div>
                          </div>
                          {partner?.logo && <p className="text-[11px] font-bold text-white/60 mt-1.5 truncate">{c.client}</p>}
                          {(() => {
                            const named = ins.contractGroups.filter((g) => g.client === c.client && g.contractName);
                            const selfFirst = (g: { contractName: string | null }) =>
                              g.contractName && c.client.toLowerCase().includes(g.contractName.toLowerCase()) ? 0 : 1;
                            const allNames = c.sites.map((st) => st.name);
                            const rest = allNames.filter((n) => !named.some((g) => g.siteNames.includes(n)));
                            const parts: { key: string; title: string | null; names: string[] }[] = named.length > 1
                              ? [
                                  ...[...named].sort((a, b) => selfFirst(a) - selfFirst(b))
                                    .map((g) => ({ key: g.key, title: g.contractName, names: g.siteNames })),
                                  ...(rest.length > 0 ? [{ key: "rest", title: null, names: rest }] : []),
                                ]
                              : [{ key: "all", title: null, names: allNames }];
                            return parts.map((part, pi) => {
                              return (
                                <div key={part.key} className={pi === 0 ? "mt-3" : "mt-4 pt-4 border-t"} style={pi === 0 ? undefined : { borderColor: `${color}33` }}>
                                  {part.title && (
                                    <div className="flex items-center justify-between gap-3 mb-2.5">
                                      <p className="text-[12.5px] font-extrabold text-white">{part.title}</p>
                                      <span className="text-[10.5px] font-bold" style={{ color }}>
                                        {part.names.length} {part.names.length === 1 ? "site" : "sites"}
                                      </span>
                                    </div>
                                  )}
                                  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                                    {part.names.map((n) => (
                                      <p key={n} dir="auto" className="text-[12px] font-bold text-white/90 leading-tight">{n}</p>
                                    ))}
                                  </div>
                                </div>
                              );
                            });
                          })()}
                          {i === brandOwner && (
                            <div className="mt-4 pt-3.5 border-t" style={{ borderColor: `${color}33` }}>
                              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                                {ins.brandLogos.map((b) => (
                                  <EqualLogo key={b.name} src={b.logo} alt={b.name} area={1100} maxW={64} maxH={32} className={logoClass(b.white, "dark")} />
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {secCompanies.length > 0 && (
                      <div className="rounded-2xl border border-white/20 p-3.5">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[13px] font-extrabold text-white">Security companies</p>
                          <div className="flex items-baseline gap-1">
                            <span className="text-[26px] font-black leading-none text-white">{secCompanies.length}</span>
                            <span className="text-[10px] font-bold text-white/45">{secCompanies.length === 1 ? "company" : "companies"}</span>
                          </div>
                        </div>
                        <div className="mt-2 divide-y divide-white/10">
                          {secCompanies.map((c) => (
                            <div key={c.name} className="py-3">
                              <div className="flex items-center justify-between gap-3">
                                <p dir="auto" className="text-[12.5px] font-extrabold text-white">{c.name}</p>
                                <span className="text-[11px] font-bold text-white/70 shrink-0">
                                  {c.sites.length} {c.sites.length === 1 ? "site" : "sites"}
                                </span>
                              </div>
                              <p dir="auto" className="text-[10.5px] text-white/45 leading-relaxed mt-1">{c.sites.join(" · ")}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {contractFile && (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center p-3" dir="ltr">
          <button aria-label="Close" className="absolute inset-0 bg-black/80" onClick={() => setContractFile(null)} />
          <div className="relative w-full max-w-lg max-h-[90vh] flex flex-col items-center">
            <button
              onClick={() => setContractFile(null)} aria-label="Close"
              className="self-end mb-2 w-9 h-9 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center"
            >
              <X size={16} className="text-white" strokeWidth={2.5} />
            </button>
            <img src={contractFile} alt="Contract" className="max-w-full max-h-[80vh] object-contain rounded-2xl bg-white" />
          </div>
        </div>
      )}

      {contractsOpen && data.insights && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" dir="ltr">
          <button aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setContractsOpen(false)} />
          <div className="relative w-full max-w-md max-h-[85vh] flex flex-col bg-brand-900 rounded-3xl border border-white/10 overflow-hidden shadow-2xl">
            <div className="shrink-0 flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
              <p className="text-[16px] font-extrabold text-white">Contracts</p>
              <button
                onClick={() => setContractsOpen(false)}
                className="w-8 h-8 rounded-full bg-red-500 hover:bg-red-600 active:scale-90 flex items-center justify-center transition-all"
              >
                <X size={15} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="rounded-2xl bg-white/[0.06] p-3">
                <p className="text-[10px] text-white/45 mb-1">Total</p>
                <p className="text-[24px] font-extrabold text-brand-lime leading-none">{data.insights.contractsActive}</p>
              </div>
              {uploadErr && <p className="text-[11px] text-red-300 bg-red-400/10 rounded-xl px-3 py-2">{uploadErr}</p>}
              {(() => {
                const fmt = (d: string | null) =>
                  d ? new Date(d + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : null;

                const renderCard = (g: (typeof data.insights extends null ? never : NonNullable<typeof data.insights>["contractGroups"][number]), nested: boolean) => {
                  const single = g.siteNames.length === 1;
                  return (
                    <div key={g.key} className={`rounded-2xl bg-white/[0.06] p-3.5 ${nested ? "bg-white/[0.04]" : ""}`}>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <p className="text-[13px] font-extrabold text-white truncate">
                          {g.contractName ?? (single ? g.siteNames[0] : (g.client ?? "بدون عميل"))}
                        </p>
                        {g.expiringSoon && (
                          <span className="text-[9px] font-bold text-red-300 bg-red-400/10 rounded-full px-2 py-0.5 shrink-0">ينتهي قريبًا</span>
                        )}
                      </div>
                      {!single && (
                        <p className="text-[10px] text-white/40 mb-1.5 leading-relaxed">{g.siteNames.join(" · ")}</p>
                      )}
                      <p className="text-[11px] text-white/55">
                        {g.opcName ? <>Service provider: <span className="text-white/80 font-semibold">{g.opcName}</span></> : "شركة التشغيل غير محدّدة"}
                      </p>
                      <p className="text-[11px] text-white/45 mt-0.5">
                        {g.start ? `${fmt(g.start)} — ${g.end ? fmt(g.end) : "حتى الآن"}` : "التواريخ غير محدّدة"}
                      </p>
                      {(() => {
                        const fileUrl = (g.lcId ? uploadedFiles[g.lcId] : null) ?? g.attachmentUrl;
                        const canUpload = !!g.lcId && hasCap("contracts.manage");
                        if (fileUrl) return (
                          <button
                            onClick={() => {
                              if (/\.pdf($|\?)/i.test(fileUrl)) window.open(fileUrl, "_blank", "noopener,noreferrer"); else setContractFile(fileUrl);
                            }}
                            className="mt-2.5 flex items-center gap-1.5 text-[11px] font-bold text-brand-sky bg-brand-sky/10 rounded-full px-3 py-1.5 active:scale-95"
                          >
                            <Eye size={13} /> View contract
                          </button>
                        );
                        if (!canUpload) return null;
                        return (
                          <label className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-lime bg-brand-lime/10 rounded-full px-3 py-1.5 active:scale-95 cursor-pointer">
                            <Upload size={13} /> {uploadingLc === g.lcId ? "Uploading..." : "Upload contract"}
                            <input
                              type="file" accept="image/*,application/pdf" className="hidden" disabled={uploadingLc === g.lcId}
                              onChange={(e) => { const f = e.target.files?.[0]; if (f && g.lcId) uploadContractFor(g.lcId, f); e.target.value = ""; }}
                            />
                          </label>
                        );
                      })()}
                    </div>
                  );
                };

                const byClient = new Map<string, typeof data.insights.contractGroups>();
                data.insights!.contractGroups.forEach((g) => {
                  const key = g.client ?? "__none__";
                  if (!byClient.has(key)) byClient.set(key, []);
                  byClient.get(key)!.push(g);
                });

                return Array.from(byClient.entries()).map(([clientKey, items]) => {
                  if (clientKey === "__none__") {
                    return items.map((g) => renderCard(g, false));
                  }
                  const multi = items.length > 1;
                  const totalSites = items.reduce((n, g) => n + g.siteNames.length, 0);
                  return (
                    <div key={clientKey}>
                      <div className="flex items-baseline justify-between px-1 mb-2">
                        <p className="text-[13px] font-extrabold text-brand-lime">{clientKey}</p>
                        {multi && <p className="text-[10px] text-white/35">{items.length} contracts · {totalSites} sites</p>}
                      </div>
                      <div className={multi ? "space-y-2.5 border-l-2 border-white/10 pl-3" : undefined}>
                        {items.map((g) => renderCard(g, multi))}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
