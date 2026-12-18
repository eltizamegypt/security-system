"use client";

import { useState,useEffect,useCallback } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import DashCard from "@/components/ui/DashCard";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import { ClipboardList,Calendar,FileSpreadsheet,GraduationCap,BarChart2,CalendarDays,ClipboardCheck,AlertTriangle,Activity } from "lucide-react";
import { useActiveOperator } from "@/components/opc/ActiveOperatorProvider";
import { useCapability } from "@/lib/utils/useCapabilities";
import { SITE_LEAD_CAP } from "@/lib/access/registry";

const SiteAttendanceCards = dynamic(() => import("@/components/dashboard/SiteAttendanceCards"), {
  ssr: false,
  loading: () => <div className="h-40 mx-4 rounded-2xl bg-brand-900/70 animate-pulse" />,
});

export default function OpcDashboard() {
  const supabase = createClient();
  const { operator } = useActiveOperator();
  const [siteScope, setSiteScope] = useState<string[]>([]);
  const canViewMonthly = useCapability("attendance.view_monthly_sheet");
  const siteLead = useCapability(SITE_LEAD_CAP);
  const canMonthlyReport = useCapability("monthly_report.opc_edit");

  const checkManagerTier = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) return;
    const { data: assignRows } = await supabase
      .from("user_site_assignments")
      .select("site_id, opc_tier")
      .eq("user_id", meRow.id)
      .eq("status", "active");
    setSiteScope((assignRows ?? []).map((r) => r.site_id as string));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { checkManagerTier(); }, [checkManagerTier]);

  return (
    <div className="px-4 pt-4 pb-8 -mx-4 sm:mx-0 bg-gray-200">
      <div className="px-4 sm:px-0">
      <div className="flex items-center gap-2 mb-2">
        <BrandDiamonds size={7} />
        <h1 className="text-xl font-bold text-brand-900">لوحة التحكم</h1>
      </div>

      </div>

      {canViewMonthly && siteScope.length > 0 && (
        <div className="-mx-4 mb-4 px-4">
          <SiteAttendanceCards siteScope={siteScope} />
        </div>
      )}

      <div className="px-4 sm:px-0">
      <div className="grid grid-cols-2 gap-3">
        <DashCard title="تسجيل التمام" desc="Attendance" tone="lime"
          icon={<ClipboardList size={18} />} href="/opc/attendance" />
        <DashCard title="الأحداث اليومية" desc="Daily Events" tone="sky"
          icon={<Calendar size={18} />} href="/opc/daily-events" />
        <DashCard title="التقرير" desc="Report" tone="navy"
          icon={<FileSpreadsheet size={18} />} href="/opc/daily-report" />
        {canMonthlyReport && (
          <DashCard title="التقرير الشهري" desc="Monthly Report" tone="navy"
            icon={<BarChart2 size={18} />} href="/opc/monthly-report" />
        )}
        <DashCard title="التدريب" desc="Training" tone="lime"
          icon={<GraduationCap size={18} />} href="/opc/training" />
        {siteLead && (
          <>
            <DashCard title="التمام الشهري" desc="Monthly Attendance" tone="sky"
              icon={<CalendarDays size={18} />} href="/opc/attendance-monthly" />
            <DashCard title="مراجعة التمام" desc="Month Review" tone="lime"
              icon={<ClipboardCheck size={18} />} href="/opc/attendance-review" />
            <DashCard title="الحوادث" desc="Incidents" tone="navy"
              icon={<AlertTriangle size={18} />} href="/opc/incidents" />
            <DashCard title="النظرة العامة" desc="Overview" tone="sky"
              icon={<Activity size={18} />} href="/opc/overview" />
          </>
        )}
      </div>

      <p className="text-[9px] text-gray-400 text-center mt-8" dir="ltr">
        Developed &amp; Architect by Major Ahmed Hadhoud
      </p>
      </div>
    </div>
  );
}
