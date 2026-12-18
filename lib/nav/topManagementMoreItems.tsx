"use client";

import { Home,ClipboardList,AlertTriangle,Calendar,BarChart2,FileText,FileCheck2 } from "lucide-react";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import type { MoreItem } from "@/components/nav/AllScreensSheet";

const CORE_TABS: MoreItem[] = [
  { href: "/top-management/dashboard",    label: "الرئيسية", icon: <Home size={18} />, section: "الأساسية" },
  { href: "/top-management/attendance",   label: "التمام",   icon: <ClipboardList size={18} />, section: "الأساسية" },
  { href: "/top-management/incidents",    label: "الحوادث",  icon: <AlertTriangle size={18} />, section: "الأساسية" },
  { href: "/top-management/daily-events", label: "الأحداث",  icon: <Calendar size={18} />, section: "الأساسية" },
];

const SECONDARY_BASE: MoreItem[] = [
  { href: "/top-management/report", label: "التقرير", icon: <BarChart2 size={18} /> },
  { href: "/top-management/monthly-report", label: "مراجعة التقرير الشهري", icon: <FileCheck2 size={18} /> },
  { href: "/top-management/contracts", label: "العقود", icon: <FileText size={18} /> },
];

function useSecondaryItems(): MoreItem[] {
  const { canSeeHref } = useScreenAccess();
  return SECONDARY_BASE.filter((m) => canSeeHref(m.href));
}

export function useTopManagementMoreItems(): MoreItem[] {
  return useSecondaryItems();
}

export function useTopManagementFullNavItems(): MoreItem[] {
  const secondary = useSecondaryItems();
  const { canSeeHref } = useScreenAccess();
  return [...CORE_TABS.filter((m) => canSeeHref(m.href)), ...secondary.map((m) => ({ ...m, section: "المزيد" }))];
}
