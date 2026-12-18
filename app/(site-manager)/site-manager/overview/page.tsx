"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import TmOpsHome from "@/components/dashboard/TmOpsHome";

export default function SiteManagerOverviewPage() {
  const [ids, setIds] = useState<string[] | null>(null);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase
        .from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      if (!me) { setIds([]); return; }
      const { data: rows } = await supabase
        .from("user_site_assignments")
        .select("site_id")
        .eq("user_id", me.id)
        .eq("status", "active");
      setIds((rows ?? []).map((r) => r.site_id as string));
    })();
  }, []);

  if (ids === null) {
    return <div className="p-8 text-center text-sm text-gray-400">جارٍ التحميل…</div>;
  }
  return <TmOpsHome siteScope={ids} attendanceOnly />;
}
