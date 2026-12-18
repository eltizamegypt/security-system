import type { SupabaseClient } from "@supabase/supabase-js";

export async function resolveLogicalContractId(
  supabase: SupabaseClient,
  clientId: string,
  opcId: string
): Promise<string | null> {
  const { data: existing } = await supabase
    .from("logical_contracts")
    .select("id").eq("client_id", clientId).eq("operating_company_id", opcId).maybeSingle();
  if (existing?.id) return existing.id;
  const { data: created, error } = await supabase
    .from("logical_contracts")
    .insert({ client_id: clientId, operating_company_id: opcId, status: "active" })
    .select("id").single();
  if (error || !created) return null;
  return created.id;
}

export async function syncSiteContractOperatingCompany(
  supabase: SupabaseClient,
  siteId: string,
  clientId: string,
  opcId: string
): Promise<void> {
  const { data: ctr } = await supabase
    .from("contracts").select("id, logical_contract_id").eq("site_id", siteId).eq("status", "active").maybeSingle();
  if (!ctr) return;
  const previousLogicalContractId = ctr.logical_contract_id as string | null;
  const logicalContractId = await resolveLogicalContractId(supabase, clientId, opcId);
  await supabase.from("contracts").update({
    operating_company_id: opcId,
    logical_contract_id: logicalContractId,
    updated_at: new Date().toISOString(),
  }).eq("id", ctr.id);

  if (previousLogicalContractId && previousLogicalContractId !== logicalContractId) {
    const [{ count: remaining }, { data: old }] = await Promise.all([
      supabase.from("contracts").select("id", { count: "exact", head: true }).eq("logical_contract_id", previousLogicalContractId),
      supabase.from("logical_contracts").select("name, notes, contract_value, attachment_url").eq("id", previousLogicalContractId).maybeSingle(),
    ]);
    const isEmptyData = !!old && !old.name && !old.notes && !old.contract_value && !old.attachment_url;
    if ((remaining ?? 0) === 0 && isEmptyData) {
      await supabase.rpc("delete_logical_contract", { p_id: previousLogicalContractId });
    }
  }
}
