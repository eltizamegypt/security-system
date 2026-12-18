import type { SupabaseClient } from "@supabase/supabase-js";
import type { SiteReadiness } from "@/lib/utils/siteReadiness";

export type WSite = {
  id: string;
  code: string;
  name: string;
  name_ar: string;
  client_id: string | null;
  operating_company_id: string | null;
  address: string | null;
  city: string | null;
  geo_lat: number | null;
  geo_lng: number | null;
  site_category: string | null;
  notes: string | null;
  status: string;
  logo_url: string | null;
  logo_dark_bg: boolean;
  logo_from_client: boolean;
  monitor_events?: boolean;
};

export type WClient = { id: string; name_ar: string; code: string; logo_url: string | null; logo_dark_bg: boolean };
export type WOpc = { id: string; name_ar: string; code: string };
export type WUser = { id: string; full_name_ar: string; full_name: string; access_role: string | null };
export type WCategory = { id: string; name_ar: string };
export type WAssignment = { id: string; site_id: string; user_id: string; opc_tier: string | null };
export type WOtherSite = { id: string; name_ar: string };

export type WizardCtx = {
  clients: WClient[];
  opcs: WOpc[];
  users: WUser[];
  categories: WCategory[];
  otherSites: WOtherSite[];
};

export type StepProps = {
  supabase: SupabaseClient;
  site: WSite | null;
  ctx: WizardCtx;
  readiness: SiteReadiness;
  refresh: () => Promise<void>;
  goNext: () => void;
};
