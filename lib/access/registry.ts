export type Area = "opc" | "site_manager" | "top_management";

export type AccessCtx = {
  area: Area;
  has: (key: string) => boolean;
  opcManager: boolean;
  mgmtLevel: "ops" | "fm" | "ceo";
};

export type ScreenDef = {
  key: string;
  routes: Partial<Record<Area, string[]>>;
  legacy?: (c: AccessCtx) => boolean;
};

export const SITE_LEAD_CAP = "opc.site_manager_screens";
const siteLeadInOpc = (c: AccessCtx) => c.area !== "opc" || c.has(SITE_LEAD_CAP);

export const SCREENS: ScreenDef[] = [
  {
    key: "attendance.view",
    routes: { opc: ["/opc/attendance"], site_manager: ["/site-manager/attendance"], top_management: ["/top-management/attendance"] },
  },
  {
    key: "attendance.monthly_page",
    routes: { opc: ["/opc/attendance-monthly", "/opc/attendance-review"], site_manager: ["/site-manager/attendance-monthly"], top_management: ["/top-management/attendance/monthly"] },
    legacy: siteLeadInOpc,
  },
  {
    key: "attendance.edit_requests_page",
    routes: { site_manager: ["/site-manager/attendance-edit-requests"] },
  },
  {
    key: "daily_events.view",
    routes: { opc: ["/opc/daily-events"], site_manager: ["/site-manager/daily-events"], top_management: ["/top-management/daily-events"] },
  },
  {
    key: "daily_report.view",
    routes: { opc: ["/opc/daily-report"], site_manager: ["/site-manager/daily-report"] },
    legacy: (c) => (c.area === "opc" ? c.opcManager : true),
  },
  {
    key: "incidents.view",
    routes: { opc: ["/opc/incidents"], site_manager: ["/site-manager/incidents"], top_management: ["/top-management/incidents"] },
    legacy: siteLeadInOpc,
  },
  {
    key: "monthly_report.view",
    routes: { opc: ["/opc/monthly-report"], site_manager: ["/site-manager/monthly-report"] },
    legacy: (c) => (c.area === "opc" ? c.has("monthly_report.opc_edit") : true),
  },
  {
    key: "monthly_report.review_page",
    routes: { top_management: ["/top-management/monthly-report"] },
    legacy: (c) => c.has("monthly_report.review"),
  },
  {
    key: "training.view",
    routes: { opc: ["/opc/training"], site_manager: ["/site-manager/training"] },
  },
  {
    key: "insights.view",
    routes: { opc: ["/opc/overview"], top_management: ["/top-management/dashboard/live"], site_manager: ["/site-manager/overview"] },
    legacy: siteLeadInOpc,
  },
  {
    key: "report.view",
    routes: { top_management: ["/top-management/report"] },
  },
  {
    key: "structure.view",
    routes: { top_management: ["/top-management/structure"] },
  },
  {
    key: "contracts.view",
    routes: { top_management: ["/top-management/contracts"] },
    legacy: (c) => c.has("contracts.manage"),
  },
];

export function screenForPath(path: string): ScreenDef | undefined {
  let best: { s: ScreenDef; len: number } | undefined;
  for (const s of SCREENS) {
    for (const list of Object.values(s.routes)) {
      for (const r of list ?? []) {
        if ((path === r || path.startsWith(r + "/")) && (!best || r.length > best.len)) best = { s, len: r.length };
      }
    }
  }
  return best?.s;
}

export type AccessState = {
  account: { role: string | null; packageId: string | null } | null;
  operatorKeys: Set<string> | null;
  has: (key: string) => boolean;
  opcManager: boolean;
  mgmtLevel: "ops" | "fm" | "ceo";
};

const AREA_BY_ROLE: Record<string, Area> = {
  operating_company: "opc",
  site_manager: "site_manager",
  top_management: "top_management",
};

export function areaOfPath(href: string): Area | undefined {
  if (href.startsWith("/opc")) return "opc";
  if (href.startsWith("/site-manager")) return "site_manager";
  if (href.startsWith("/top-management")) return "top_management";
  return undefined;
}

export function decideScreen(screen: ScreenDef | undefined, st: AccessState, area?: Area): boolean {
  if (!screen) return true;
  if (!st.account) return true;
  if (st.operatorKeys !== null) return st.operatorKeys.has(screen.key);
  if (st.account.packageId) return st.has(screen.key);
  const a = area ?? AREA_BY_ROLE[st.account.role ?? ""];
  if (!a) return true;
  return screen.legacy ? screen.legacy({ area: a, has: st.has, opcManager: st.opcManager, mgmtLevel: st.mgmtLevel }) : true;
}

export type ActionDef = { key: string; legacy?: (c: AccessCtx) => boolean };

const A = (key: string, legacy?: ActionDef["legacy"]): ActionDef => ({ key, legacy });
const opsOnly = (c: AccessCtx) => c.mgmtLevel === "ops";

export const ACTIONS: ActionDef[] = [
  A("attendance.tm_control", opsOnly),
  A("incidents.tm_control", opsOnly),
  A("training.create"),
  A("training.edit"),
  A("training.delete"),
  A("training.export"),
  A("daily_events.create"),
  A("incident.create"),
  A("attendance.backfill"),
  A("queries.view"),
  A("queries.send"),
  A("insights.panel_attendance"),
  A("insights.panel_incidents"),
  A("insights.panel_events"),
  A("insights.panel_report"),
  A("settings.report_sheets"),
  A("settings.report_defaults"),
  A("settings.deployment_points"),
];

export function decideAction(key: string, st: AccessState, area?: Area): boolean {
  const def = ACTIONS.find((a) => a.key === key);
  if (!def) return st.has(key);
  if (!st.account) return true;
  if (st.operatorKeys !== null) return st.operatorKeys.has(key);
  if (st.account.packageId) return st.has(key);
  const a = area ?? AREA_BY_ROLE[st.account.role ?? ""];
  if (!a) return true;
  return def.legacy ? def.legacy({ area: a, has: st.has, opcManager: st.opcManager, mgmtLevel: st.mgmtLevel }) : true;
}
