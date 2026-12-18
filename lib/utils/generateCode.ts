import type { SupabaseClient } from "@supabase/supabase-js";

export async function generateCode(
  supabase: SupabaseClient,
  table: string,
  prefix: string
): Promise<string> {
  const { data } = await supabase
    .from(table)
    .select("code")
    .like("code", `${prefix}-%`)
    .order("code", { ascending: false })
    .limit(1)
    .maybeSingle();

  let seedNext = 1;
  if (data?.code) {
    const match = String(data.code).match(/(\d+)$/);
    if (match) seedNext = parseInt(match[1], 10) + 1;
  }

  const { data: code, error } = await supabase.rpc("generate_entity_code", {
    p_entity: table,
    p_prefix: `${prefix}-`,
    p_min: seedNext,
  });

  if (error || !code) {
    return `${prefix}-${String(seedNext).padStart(6, "0")}`;
  }
  return code as string;
}
