"use client";

import { usePathname } from "next/navigation";
import AppHeader from "@/components/nav/AppHeader";
import type { User } from "@supabase/supabase-js";

export default function TopManagementNav({ user, mgmtLevel }: { user: User; mgmtLevel?: "ops" | "fm" | "ceo" }) {
  const pathname = usePathname();
  if (pathname === "/top-management/dashboard" || pathname === "/top-management/dashboard/live") return null;
  return <AppHeader user={user} role="top_management" mgmtLevel={mgmtLevel} />;
}
