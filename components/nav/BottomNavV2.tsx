"use client";

import { useCapability } from "@/lib/utils/useCapabilities";
import { SITE_LEAD_CAP } from "@/lib/access/registry";
import { useState,useEffect } from "react";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { AppRole } from "@/components/nav/AppHeader";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import { Home,ClipboardList,AlertTriangle,Calendar,LayoutGrid,CalendarDays,BarChart2,Activity,Building2,FileEdit } from "lucide-react";
import type { ReactNode } from "react";
import AllScreensSheet,{ type MoreItem } from "@/components/nav/AllScreensSheet";
import { useTopManagementMoreItems } from "@/lib/nav/topManagementMoreItems";
import { useScreenAccess } from "@/lib/access/useScreenAccess";

type Tab = { href: string; label: string; icon: ReactNode; badge?: boolean };

const TABS: Record<AppRole, { tabs: Tab[]; more: MoreItem[] }> = {
  top_management: {
    tabs: [
      { href: "/top-management/dashboard",    label: "الرئيسية", icon: <Home size={19} /> },
      { href: "/top-management/attendance",   label: "التمام",   icon: <ClipboardList size={19} /> },
      { href: "/top-management/incidents",    label: "الحوادث",  icon: <AlertTriangle size={19} />, badge: true },
      { href: "/top-management/daily-events", label: "الأحداث",  icon: <Calendar size={19} /> },
    ],
    more: [],
  },
  site_manager: {
    tabs: [
      { href: "/site-manager/dashboard",    label: "الرئيسية", icon: <Home size={19} /> },
      { href: "/site-manager/attendance",   label: "التمام",   icon: <ClipboardList size={19} /> },
      { href: "/site-manager/daily-events", label: "الأحداث",  icon: <Calendar size={19} /> },
    ],
    more: [
      { href: "/site-manager/monthly-report",     label: "التقرير الشهري",  icon: <BarChart2 size={18} /> },
      { href: "/site-manager/attendance-monthly", label: "التمام الشهري",   icon: <CalendarDays size={18} /> },
      { href: "/site-manager/attendance-edit-requests", label: "طلبات التعديل", icon: <FileEdit size={18} /> },
    ],
  },

  opc: {
    tabs: [
      { href: "/opc/dashboard",    label: "الرئيسية", icon: <Home size={19} /> },
      { href: "/opc/attendance",   label: "التمام",   icon: <ClipboardList size={19} /> },
      { href: "/opc/daily-events", label: "الأحداث",  icon: <Calendar size={19} /> },
    ],
    more: [
    ],
  },
  developer: {
    tabs: [
      { href: "/developer/dashboard",      label: "الرئيسية",      icon: <Home size={19} /> },
    ],
    more: [
      { href: "/developer/foundation", label: "شاشات التأسيس", icon: <Building2 size={18} /> },
    ],
  },
};

const OPC_SITE_LEAD: MoreItem[] = [
  { href: "/opc/attendance-monthly", label: "التمام الشهري", icon: <CalendarDays size={18} /> },
  { href: "/opc/attendance-review", label: "مراجعة التمام", icon: <ClipboardList size={18} /> },
  { href: "/opc/incidents", label: "الحوادث", icon: <AlertTriangle size={18} /> },
  { href: "/opc/overview", label: "النظرة العامة", icon: <Activity size={18} /> },
];

export default function BottomNavV2({ role, mgmtLevel }: { role: AppRole; mgmtLevel?: "ops" | "fm" | "ceo" }) {
  const pathname = usePathname();
  const router = useRouter();
  const ceoLocked = role === "top_management" && mgmtLevel === "ceo";
  const [moreOpen, setMoreOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [badgeCount, setBadgeCount] = useState(0);
  const { canSeeHref } = useScreenAccess();
  const tabs = TABS[role].tabs.filter((t) => canSeeHref(t.href));
  const tmMore = useTopManagementMoreItems();
  const siteLead = useCapability(SITE_LEAD_CAP);
  const base = role === "opc" && siteLead ? [...OPC_SITE_LEAD, ...TABS.opc.more] : TABS[role].more;
  const more: MoreItem[] = (role === "top_management" ? tmMore : base).filter((m) => canSeeHref(m.href));

  const isWelcome = role === "top_management" && pathname === "/top-management/dashboard";

  useEffect(() => {
    if (role !== "top_management") return;
    const supabase = createClient();
    supabase.from("incidents").select("id", { count: "exact", head: true })
      .eq("status", "executive_review").then(({ count }) => setBadgeCount(count ?? 0));
  }, [role, pathname]);

  const moreActive = more.some((m) => m.href && pathname.startsWith(m.href));

  if (role === "top_management" && mgmtLevel !== "ops" && pathname === "/top-management/dashboard/live") return null;

  return (
    <>
      {!expanded && (
        <button
          onClick={() => {
            if (isWelcome) return router.push("/top-management/dashboard/live");
            if (ceoLocked) return router.push("/top-management/dashboard");
            setExpanded(true);
          }}
          aria-label={isWelcome ? "ابدأ" : ceoLocked ? "الرئيسية" : "فتح التنقل"}
          data-bottom-nav="true"
          className="fixed z-50 flex flex-col items-center justify-center gap-2 rounded-full bg-gradient-to-br from-brand-700 to-brand-900 shadow-[0_8px_30px_-8px_rgba(15,23,42,0.45)] border border-white/10 active:scale-90 transition-transform"
          style={{
            width: isWelcome ? 84 : 52, height: isWelcome ? 84 : 52,
            left: "50%", transform: "translateX(-50%)",
            bottom: "calc(0.75rem + env(safe-area-inset-bottom))",
          }}
        >
          {isWelcome && <span className="text-[10px] font-bold text-white leading-none" style={{ letterSpacing: "0.06em" }}>START</span>}
          <BrandDiamonds size={isWelcome ? 12 : 11} />
          {tabs.some((t) => t.badge) && badgeCount > 0 && (
            <span className="absolute top-0 left-0 bg-red-600 text-white text-[8px] font-bold min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center border-2 border-brand-900">
              {badgeCount}
            </span>
          )}
        </button>
      )}

      {expanded && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setExpanded(false)} aria-hidden="true" />
          <nav dir="rtl" data-bottom-nav="true" className="fixed bottom-0 inset-x-0 z-50 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2" aria-label="التنقل الرئيسي">
        <div className="max-w-sm mx-auto flex items-stretch gap-1 bg-gradient-to-br from-brand-700 to-brand-900 backdrop-blur-xl rounded-full shadow-[0_8px_30px_-8px_rgba(15,23,42,0.45)] border border-white/10 px-1.5 py-1.5">
          {tabs.map((t) => {
            const active = pathname.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 rounded-full py-2 transition-all duration-300 ${
                  active ? "bg-brand-lime text-brand-900 shadow-[0_0_14px_-2px_rgba(206,218,81,0.6)]" : "text-white/55"
                }`}
              >
                {t.badge && badgeCount > 0 && (
                  <span className="absolute top-0.5 left-[22%] bg-red-600 text-white text-[8px] font-bold min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center border-2 border-brand-900">
                    {badgeCount}
                  </span>
                )}
                {t.icon}
                <span className={`text-[8.5px] whitespace-nowrap ${active ? "font-bold" : "font-medium"}`}>{t.label}</span>
              </Link>
            );
          })}

          {more.length > 0 && (
            <button
              onClick={() => { setMoreOpen(true); setExpanded(false); }}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 rounded-full py-2 transition-all duration-300 ${
                moreActive ? "bg-brand-lime text-brand-900 shadow-[0_0_14px_-2px_rgba(206,218,81,0.6)]" : "text-white/55"
              }`}
              aria-label="المزيد من الشاشات"
            >
              <LayoutGrid size={19} />
              <span className={`text-[8.5px] whitespace-nowrap ${moreActive ? "font-bold" : "font-medium"}`}>المزيد</span>
            </button>
          )}
        </div>
          </nav>
        </>
      )}

      <AllScreensSheet items={more} open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  );
}
