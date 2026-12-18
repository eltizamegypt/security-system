"use client";

import { useState,useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { AppRole } from "@/components/nav/AppHeader";
import { Home,ClipboardList,AlertTriangle,Calendar,LayoutGrid,BarChart2,FileText,CalendarDays,X,Building2,FileEdit } from "lucide-react";
import type { ReactNode } from "react";

type Tab = { href: string; label: string; icon: ReactNode; badge?: boolean };
type MoreItem = { href?: string; label: string; icon: ReactNode; soon?: boolean };

const TABS: Record<AppRole, { tabs: Tab[]; more: MoreItem[] }> = {
  top_management: {
    tabs: [
      { href: "/top-management/dashboard",    label: "الرئيسية", icon: <Home size={20} /> },
      { href: "/top-management/attendance",   label: "التمام",   icon: <ClipboardList size={20} /> },
      { href: "/top-management/incidents",    label: "الحوادث",  icon: <AlertTriangle size={20} />, badge: true },
      { href: "/top-management/daily-events", label: "الأحداث",  icon: <Calendar size={20} /> },
    ],
    more: [
    ],
  },
  site_manager: {
    tabs: [
      { href: "/site-manager/dashboard",    label: "الرئيسية", icon: <Home size={20} /> },
      { href: "/site-manager/attendance",   label: "التمام",   icon: <ClipboardList size={20} /> },
      { href: "/site-manager/daily-events", label: "الأحداث",  icon: <Calendar size={20} /> },
    ],
    more: [
      { href: "/site-manager/daily-report",       label: "التقرير اليومي",  icon: <FileText size={18} /> },
      { href: "/site-manager/monthly-report",     label: "التقرير الشهري",  icon: <BarChart2 size={18} /> },
      { href: "/site-manager/attendance-monthly", label: "التمام الشهري",   icon: <CalendarDays size={18} /> },
      { href: "/site-manager/attendance-edit-requests", label: "طلبات التعديل", icon: <FileEdit size={18} /> },
    ],
  },
  opc: {
    tabs: [
      { href: "/opc/dashboard",    label: "الرئيسية", icon: <Home size={20} /> },
      { href: "/opc/attendance",   label: "التمام",   icon: <ClipboardList size={20} /> },
      { href: "/opc/daily-events", label: "الأحداث",  icon: <Calendar size={20} /> },
    ],
    more: [
    ],
  },
  developer: {
    tabs: [
      { href: "/developer/dashboard",      label: "الرئيسية",      icon: <Home size={20} /> },
    ],
    more: [
      { href: "/developer/foundation", label: "شاشات التأسيس", icon: <Building2 size={18} /> },
    ],
  },
};

export default function BottomNav({ role }: { role: AppRole }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [badgeCount, setBadgeCount] = useState(0);
  const { tabs, more } = TABS[role];

  useEffect(() => {
    if (role !== "top_management") return;
    const supabase = createClient();
    supabase
      .from("incidents")
      .select("id", { count: "exact", head: true })
      .eq("status", "executive_review")
      .then(({ count }) => setBadgeCount(count ?? 0));
  }, [role, pathname]);

  const moreActive = more.some((m) => m.href && pathname.startsWith(m.href));

  return (
    <>
      <nav
        dir="rtl"
        className="fixed bottom-0 inset-x-0 z-50 bg-white/90 backdrop-blur-md border-t border-brand-100 flex px-1 pt-1.5 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
        aria-label="التنقل الرئيسي"
      >
        {tabs.map((t) => {
          const active = pathname.startsWith(t.href);
          return (
            <Link key={t.href} href={t.href} className="flex-1 flex flex-col items-center gap-0.5 relative py-0.5">
              {t.badge && badgeCount > 0 && (
                <span className="absolute -top-0.5 right-[26%] bg-red-600 text-white text-[8px] font-bold min-w-[15px] h-[15px] px-0.5 rounded-full flex items-center justify-center">
                  {badgeCount}
                </span>
              )}
              <span className={active ? "text-brand-900" : "text-brand-300"}>{t.icon}</span>
              <span className={`text-[9px] ${active ? "font-bold text-brand-900" : "font-medium text-brand-300"}`}>{t.label}</span>
            </Link>
          );
        })}
        {more.length > 0 && (
          <button
            onClick={() => setMoreOpen(true)}
            className="flex-1 flex flex-col items-center gap-0.5 py-0.5"
            aria-label="المزيد من الشاشات"
          >
            <span className={moreActive ? "text-brand-900" : "text-brand-300"}><LayoutGrid size={20} /></span>
            <span className={`text-[9px] ${moreActive ? "font-bold text-brand-900" : "font-medium text-brand-300"}`}>المزيد</span>
          </button>
        )}
      </nav>

      {more.length > 0 && moreOpen && (
        <div className="fixed inset-0 z-[60]" dir="rtl">
          <div className="absolute inset-0 bg-brand-900/40 backdrop-blur-[2px]" onClick={() => setMoreOpen(false)} />
          <div className="absolute bottom-0 inset-x-0 bg-white rounded-t-2xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="w-9 h-1 bg-brand-100 rounded-full mx-auto mb-3" aria-hidden="true" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-bold text-brand-900">جميع الشاشات</h3>
              <button onClick={() => setMoreOpen(false)} aria-label="إغلاق" className="text-brand-300 hover:text-brand-900">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-1">
              {more.map((m) =>
                m.soon || !m.href ? (
                  <div key={m.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl opacity-45 select-none">
                    <span className="text-brand-300">{m.icon}</span>
                    <span className="text-[12.5px] font-medium text-brand-400 flex-1">{m.label}</span>
                    <span className="text-[8.5px] font-bold bg-brand-surface text-brand-400 px-2 py-0.5 rounded-full">قريبًا</span>
                  </div>
                ) : (
                  <Link
                    key={m.label}
                    href={m.href}
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-brand-50 transition-colors"
                  >
                    <span className="text-brand-700">{m.icon}</span>
                    <span className="text-[12.5px] font-semibold text-brand-900">{m.label}</span>
                  </Link>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
