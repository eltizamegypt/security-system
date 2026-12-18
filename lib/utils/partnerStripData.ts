import { createClient } from "@/lib/supabase/client";
import { normalizeConfig,type StripBrand,type StripClient,type StripData,type StripSite } from "./partnerStrip";

export async function loadPartnerStrip(): Promise<StripData> {
  const supabase = createClient();
  const [c, s, b, cfg] = await Promise.all([
    supabase.from("clients").select("id, name_ar, logo_url, logo_dark_bg").eq("status", "active").order("name_ar"),
    supabase.from("sites").select("id, name_ar, client_id, logo_url, logo_from_client, logo_dark_bg").eq("status", "active").order("name_ar"),
    supabase.from("insight_brand_logos").select("id, name, logo_url, logo_dark_bg").eq("status", "active").order("display_order"),
    supabase.from("partner_strip_config").select("config").eq("id", 1).maybeSingle(),
  ]);
  const failed = c.error ?? s.error ?? b.error;
  if (failed) throw failed;
  return {
    clients: (c.data ?? []) as StripClient[],
    sites: (s.data ?? []) as StripSite[],
    brands: (b.data ?? []) as StripBrand[],
    config: normalizeConfig(cfg.data?.config),
  };
}
