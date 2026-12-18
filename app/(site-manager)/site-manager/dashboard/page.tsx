"use client";

import dynamic from "next/dynamic";
import DashCard from "@/components/ui/DashCard";
import SiteManagerDashboardProvider,{ useSiteManagerDashboard } from "@/components/dashboard/SiteManagerDashboardProvider";
import AttendanceProgressStrip from "@/components/dashboard/AttendanceProgressStrip";
import DailyReportProgressStrip from "@/components/dashboard/DailyReportProgressStrip";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import { useCapability } from "@/lib/utils/useCapabilities";
import { ClipboardList,Calendar,BarChart2,GraduationCap } from "lucide-react";

const SiteAttendanceCards = dynamic(() => import("@/components/dashboard/SiteAttendanceCards"), {
  ssr: false,
  loading: () => <div className="h-40 mx-4 rounded-2xl bg-brand-900/70 animate-pulse" />,
});

const MonthReviewCard = dynamic(() => import("@/components/dashboard/MonthReviewCard"), { ssr: false });

export default function SiteManagerDashboard() {
  return (
    <SiteManagerDashboardProvider>
      <DashboardBody />
    </SiteManagerDashboardProvider>
  );
}

function DashboardBody() {
  const { sites, loading } = useSiteManagerDashboard();
  const canViewSheet = useCapability("attendance.view_monthly_sheet");
  return (
    <div className="px-4 pt-4 pb-8">
      <div className="flex items-center justify-between gap-2 mb-2">
        <span />
        <div className="flex items-center gap-2" dir="ltr">
          <h1 className="text-xl font-bold text-brand-900">Dashboard</h1>
          <BrandDiamonds size={7} />
        </div>
      </div>

      {canViewSheet && !loading && <MonthReviewCard sites={sites.map((s) => ({ id: s.id, name: s.name }))} />}

      {canViewSheet && !loading && (
        <div className="-mx-4 mb-4 px-4">
          <SiteAttendanceCards siteScope={sites.map((s) => s.id)} />
        </div>
      )}

      <AttendanceProgressStrip />

      <DailyReportProgressStrip />

      <div className="grid grid-cols-2 gap-3">
        <DashCard title="اعتماد التمام" desc="Attendance" tone="sky"
          icon={<ClipboardList size={18} />} href="/site-manager/attendance" />
        <DashCard title="الأحداث اليومية" desc="Daily Events" tone="lime"
          icon={<Calendar size={18} />} href="/site-manager/daily-events" />
        <DashCard title="التقرير الشهري" desc="Monthly Report" tone="navy"
          icon={<BarChart2 size={18} />} href="/site-manager/monthly-report" />
        <DashCard title="التدريب" desc="Training" tone="sky"
          icon={<GraduationCap size={18} />} href="/site-manager/training" />
      </div>

      <p className="text-[9px] text-gray-400 text-center mt-8" dir="ltr">
        Developed &amp; Architect by Major Ahmed Hadhoud
      </p>
    </div>
  );
}
