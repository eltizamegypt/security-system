import { createClient } from "@/lib/supabase/client";
import { loadAccount } from "@/lib/access/accountCache";

let cached: Promise<string[] | null> | null = null;

export function mySiteIds(): Promise<string[] | null> {
  if (cached) return cached;
  cached = (async () => {
    const acc = await loadAccount();
    if (acc.role === "top_management" || acc.role === "developer") return null;
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user.id).maybeSingle();
    if (!me) return [];
    const { data } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", me.id).eq("status", "active");
    return Array.from(new Set((data ?? []).map((r) => r.site_id as string)));
  })();
  return cached;
}
