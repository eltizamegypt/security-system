"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type MgmtLevel = "ops" | "fm" | "ceo";

export function useMgmtLevel() {
  const [level, setLevel] = useState<MgmtLevel>("ops");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (!cancelled) setLoading(false); return; }
      const { data } = await supabase
        .from("users")
        .select("access_role, mgmt_level")
        .eq("auth_user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      const role = data?.access_role as string | undefined;
      const lvl = (data?.mgmt_level as MgmtLevel | null) ?? "ops";
      setLevel(role === "developer" ? "ops" : lvl);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, []);

  return { level, isOps: level === "ops", loading };
}
