"use client";

import { useEffect } from "react";
import { usePathname,useRouter } from "next/navigation";
import { screenForPath } from "@/lib/access/registry";
import { useScreenAccess } from "@/lib/access/useScreenAccess";

export default function ScreenGuard({ home, children }: { home: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, canSeeHref } = useScreenAccess();
  const managed = !!screenForPath(pathname);
  const denied = ready && managed && !canSeeHref(pathname);
  useEffect(() => {
    if (denied) router.replace(home);
  }, [denied, home, router]);
  return denied ? null : <>{children}</>;
}
