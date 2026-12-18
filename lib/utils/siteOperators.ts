import type { SupabaseClient } from "@supabase/supabase-js";

export type OperatorRole = "manager" | "supervisor";

export type SiteOperator = {
  id: string;
  site_id: string;
  full_name: string;
  role: OperatorRole;
  active: boolean;
};

export async function fetchActiveOperators(
  supabase: SupabaseClient,
  siteId: string
): Promise<SiteOperator[]> {
  const { data } = await supabase
    .from("site_operators")
    .select("id, site_id, full_name, role, active")
    .eq("site_id", siteId)
    .eq("active", true)
    .order("role", { ascending: true })
    .order("full_name", { ascending: true });
  return (data ?? []) as SiteOperator[];
}

export async function fetchAllOperators(
  supabase: SupabaseClient,
  siteId: string
): Promise<SiteOperator[]> {
  const { data } = await supabase
    .from("site_operators")
    .select("id, site_id, full_name, role, active")
    .eq("site_id", siteId)
    .order("active", { ascending: false })
    .order("full_name", { ascending: true });
  return (data ?? []) as SiteOperator[];
}

export async function siteUsesSharedAccount(
  supabase: SupabaseClient,
  siteId: string
): Promise<boolean> {
  const { count } = await supabase
    .from("site_operators")
    .select("id", { count: "exact", head: true })
    .eq("site_id", siteId)
    .eq("active", true);
  return (count ?? 0) > 0;
}

export async function verifyOperatorPin(
  supabase: SupabaseClient,
  operatorId: string,
  pin: string
): Promise<boolean> {
  const { data, error } = await supabase.rpc("verify_operator_pin", {
    p_operator: operatorId,
    p_pin: pin,
  });
  if (error) return false;
  return data === true;
}

export async function changeOperatorPin(
  supabase: SupabaseClient,
  operatorId: string,
  oldPin: string,
  newPin: string
): Promise<boolean> {
  const { data, error } = await supabase.rpc("change_operator_pin", {
    p_operator: operatorId,
    p_old_pin: oldPin,
    p_new_pin: newPin,
  });
  if (error) return false;
  return data === true;
}

export async function createOperator(
  supabase: SupabaseClient,
  siteId: string,
  fullName: string,
  role: OperatorRole,
  pin: string,
  createdBy: string | null
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("site_operators").insert({
    site_id: siteId,
    full_name: fullName.trim(),
    role,
    pin,
    created_by: createdBy,
  });
  return { error: error?.message ?? null };
}

export async function updateOperator(
  supabase: SupabaseClient,
  operatorId: string,
  patch: { full_name?: string; role?: OperatorRole; active?: boolean; pin?: string }
): Promise<{ error: string | null }> {
  const clean: Record<string, unknown> = {};
  if (patch.full_name !== undefined) clean.full_name = patch.full_name.trim();
  if (patch.role !== undefined) clean.role = patch.role;
  if (patch.active !== undefined) clean.active = patch.active;
  if (patch.pin) clean.pin = patch.pin;
  const { error } = await supabase.from("site_operators").update(clean).eq("id", operatorId);
  return { error: error?.message ?? null };
}
