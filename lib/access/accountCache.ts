import { createClient } from "@/lib/supabase/client";

export type Account = { role: string | null; packageId: string | null; opcTierManager: boolean; mgmtLevel: "ops" | "fm" | "ceo" };

export let account: Account | null = null;
let inflight: Promise<Account> | null = null;

export async function loadAccount(): Promise<Account> {
  if (account) return account;
  if (inflight) return inflight;
  inflight = (async () => {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return (account = { role: null, packageId: null, opcTierManager: false, mgmtLevel: "ops" });
    const { data: me } = await supabase.from("users").select("id, access_role, package_id, mgmt_level").eq("auth_user_id", user.id).maybeSingle();
    let manager = false;
    if (me?.access_role === "operating_company") {
      const { data: a } = await supabase.from("user_site_assignments").select("opc_tier").eq("user_id", me.id).eq("status", "active");
      manager = (a ?? []).some((r) => r.opc_tier === "manager");
    }
    return (account = {
      role: (me?.access_role as string | null) ?? null,
      packageId: (me?.package_id as string | null) ?? null,
      opcTierManager: manager,
      mgmtLevel: me?.access_role === "developer" ? "ops" : ((me?.mgmt_level as "ops" | "fm" | "ceo" | null) ?? "ops"),
    });
  })();
  return inflight;
}

export function refreshAccount() {
  account = null;
  inflight = null;
  return loadAccount();
}

