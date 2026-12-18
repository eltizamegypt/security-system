"use client";

import { createContext,useContext,useEffect,useRef,useState,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { getSmSelectedSite,setSmSelectedSite } from "@/lib/utils/smSelectedSite";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

export type DashSite = { id: string; name: string };

export type AttendanceMonthRow = {
  operational_date: string;
  status: string;
  shiftCode: "SHF-DAY" | "SHF-NIGHT" | string;
};

type Ctx = {
  loading: boolean;
  sites: DashSite[];
  selectedSiteId: string;
  selectedSite: DashSite | null;
  setSelectedSiteId: (id: string) => void;
  cycleSite: () => void;

  monthDataLoading: boolean;
  attendanceMonthRows: AttendanceMonthRow[];
  lastReportSentDate: string | null;
  reloadMonth: () => void;
};

const DashboardCtx = createContext<Ctx | null>(null);

export function useSiteManagerDashboard(): Ctx {
  const ctx = useContext(DashboardCtx);
  if (!ctx) throw new Error("useSiteManagerDashboard must be used within SiteManagerDashboardProvider");
  return ctx;
}

function currentMonthBounds() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const daysInMonth = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    monthStart: `${y}-${pad(m)}-01`,
    monthEnd: `${y}-${pad(m)}-${pad(daysInMonth)}`,
  };
}

export default function SiteManagerDashboardProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [sites, setSites] = useState<DashSite[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState("");

  const [monthDataLoading, setMonthDataLoading] = useState(true);
  const [attendanceMonthRows, setAttendanceMonthRows] = useState<AttendanceMonthRow[]>([]);
  const [lastReportSentDate, setLastReportSentDate] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase
        .from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      if (!meRow) { setLoading(false); return; }

      const { data: assignRows } = await supabase
        .from("user_site_assignments")
        .select("site_id, sites(id, name_ar)")
        .eq("user_id", meRow.id)
        .eq("status", "active");

      type Asg = { site_id: string; sites: { id: string; name_ar: string } | null };
      const list: DashSite[] = ((assignRows ?? []) as unknown as Asg[])
        .filter((a) => a.sites)
        .map((a) => ({ id: a.sites!.id, name: a.sites!.name_ar || "—" }));

      setSites(list);
      const saved = getSmSelectedSite();
      const initial = (saved && list.some((s) => s.id === saved)) ? saved : (list[0]?.id || "");
      setSelectedSiteId((prev) => prev || initial);
      setLoading(false);
    })();
  }, []);

  const loadedSiteRef = useRef<string>("");
  const fetchMonth = useCallback(async (siteId: string, isCancelled: () => boolean = () => false) => {
    if (!siteId) return;
    if (loadedSiteRef.current !== siteId) setMonthDataLoading(true);
    const supabase = createClient();
    const { monthStart, monthEnd } = currentMonthBounds();

    const [attRes, reportRes] = await Promise.all([
      supabase
        .from("attendance")
        .select("operational_date, status, shifts(code)")
        .eq("site_id", siteId)
        .gte("operational_date", monthStart)
        .lte("operational_date", monthEnd),
      supabase
        .from("daily_reports")
        .select("operational_date")
        .eq("site_id", siteId)
        .eq("status", "sent")
        .order("operational_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (isCancelled()) return;

    type Raw = { operational_date: string; status: string; shifts: { code: string } | null };
    const rows: AttendanceMonthRow[] = ((attRes.data ?? []) as unknown as Raw[]).map((r) => ({
      operational_date: r.operational_date,
      status: r.status,
      shiftCode: r.shifts?.code ?? "SHF-DAY",
    }));

    setAttendanceMonthRows(rows);
    setLastReportSentDate((reportRes.data?.operational_date as string | undefined) ?? null);
    loadedSiteRef.current = siteId;
    setMonthDataLoading(false);
  }, []);

  const [monthReloadTick, setMonthReloadTick] = useState(0);
  const reloadMonth = useCallback(() => setMonthReloadTick((t) => t + 1), []);

  useEffect(() => {
    if (!selectedSiteId) return;
    let cancelled = false;
    void fetchMonth(selectedSiteId, () => cancelled);
    return () => { cancelled = true; };
  }, [selectedSiteId, monthReloadTick, fetchMonth]);

  useLiveRefresh({
    name: "sm-dashboard-month",
    tables: [
      { table: "attendance", filter: `site_id=eq.${selectedSiteId}` },
      { table: "daily_reports", filter: `site_id=eq.${selectedSiteId}` },
    ],
    enabled: !!selectedSiteId,
    onRefresh: () => fetchMonth(selectedSiteId),
  });

  const selectSite = useCallback((id: string) => {
    setSelectedSiteId(id);
    setSmSelectedSite(id);
  }, []);

  const cycleSite = useCallback(() => {
    setSelectedSiteId((cur) => {
      if (sites.length < 2) return cur;
      const idx = sites.findIndex((s) => s.id === cur);
      const next = sites[(idx + 1) % sites.length].id;
      setSmSelectedSite(next);
      return next;
    });
  }, [sites]);

  const selectedSite = sites.find((s) => s.id === selectedSiteId) ?? null;

  return (
    <DashboardCtx.Provider
      value={{
        loading, sites, selectedSiteId, selectedSite, setSelectedSiteId: selectSite, cycleSite,
        monthDataLoading, attendanceMonthRows, lastReportSentDate, reloadMonth,
      }}
    >
      {children}
    </DashboardCtx.Provider>
  );
}
