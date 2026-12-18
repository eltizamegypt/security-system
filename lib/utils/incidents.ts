import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage } from "@/lib/utils/image";

export type IncidentStatus =
  | "draft"
  | "submitted"
  | "reviewed"
  | "approved"
  | "executive_review"
  | "sent"
  | "archived";

export type RouteChoice = "send_client" | "show_top_management";
export type ExecutiveAction = "mark" | "edit_greenlight";

export type IncidentCategory = { id: string; code: string; name: string; name_ar: string };

export type Incident = {
  id: string;
  code: string;
  site_id: string;
  shift_id: string | null;
  incident_datetime: string | null;
  category_id: string | null;
  severity_id: string | null;
  location_point_id: string | null;
  location_free: string | null;
  category_free_text: string | null;
  description: string | null;
  immediate_action: string | null;
  concerned_party: string | null;
  recommendations: string | null;
  reported_by: string | null;
  reported_by_display_name: string | null;
  reported_by_display_title: string | null;
  received_by_display_name: string | null;
  received_by_display_title: string | null;
  received_by: string | null;
  preparer_name: string | null;
  preparer_title: string | null;
  status: IncidentStatus;
  route_choice: RouteChoice | null;
  executive_action: ExecutiveAction | null;
  top_management_note: string | null;
  client_contact_id: string | null;
  project_manager_name: string | null;
  cc_emails: string[] | null;
  sent_to_client_at: string | null;
  pdf_attachment_id: string | null;
  created_at: string;
};

export async function fetchIncidentCategories(supabase: SupabaseClient): Promise<IncidentCategory[]> {
  const { data } = await supabase
    .from("ref_incident_categories")
    .select("id, code, name, name_ar")
    .eq("status", "active")
    .order("display_order");
  return (data ?? []) as IncidentCategory[];
}

export async function generateIncidentCode(supabase: SupabaseClient, siteId: string): Promise<string> {
  const { data, error } = await supabase.rpc("generate_incident_code", { p_site_id: siteId });
  if (error || !data) {
    return `INC-${Date.now()}`;
  }
  return data as string;
}

export async function uploadIncidentPhoto(supabase: SupabaseClient, file: File): Promise<string | null> {
  const compressed = await compressImage(file);
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
  const { error } = await supabase.storage.from("incident-photos").upload(path, compressed);
  if (error) return null;
  const { data } = supabase.storage.from("incident-photos").getPublicUrl(path);
  return data.publicUrl;
}

export async function attachPhotosToIncident(
  supabase: SupabaseClient,
  incidentId: string,
  urls: string[],
  createdBy: string | null
) {
  if (urls.length === 0) return;
  const { error } = await supabase.from("attachments").insert(
    urls.map((url, i) => ({
      code: `ATT-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      entity_type: "incident",
      entity_id: incidentId,
      file_url: url,
      created_by: createdBy,
    }))
  );
  if (error) {
    // eslint-disable-next-line no-console
    console.error("attachPhotosToIncident failed:", error.message);
  }
}

export async function deleteIncidentPhoto(supabase: SupabaseClient, incidentId: string, url: string) {
  const { error } = await supabase.from("attachments").delete()
    .eq("entity_type", "incident").eq("entity_id", incidentId).eq("file_url", url);
  return !error;
}

export async function fetchPhotosForIncidents(
  supabase: SupabaseClient,
  incidentIds: string[]
): Promise<Record<string, string[]>> {
  if (incidentIds.length === 0) return {};
  const { data } = await supabase
    .from("attachments")
    .select("entity_id, file_url")
    .eq("entity_type", "incident")
    .in("entity_id", incidentIds)
    .order("created_at", { ascending: true });

  const map: Record<string, string[]> = {};
  (data ?? []).forEach((a: { entity_id: string; file_url: string }) => {
    if (!map[a.entity_id]) map[a.entity_id] = [];
    map[a.entity_id].push(a.file_url);
  });
  return map;
}

export type ClientContact = { id: string; name: string; role: string | null; email: string | null };

export async function fetchClientContactsForSite(supabase: SupabaseClient, siteId: string): Promise<ClientContact[]> {
  const { data: site } = await supabase.from("sites").select("client_id").eq("id", siteId).maybeSingle();
  if (!site?.client_id) return [];
  const { data } = await supabase
    .from("client_contacts")
    .select("id, name, role, email")
    .eq("client_id", site.client_id)
    .eq("status", "active")
    .order("is_primary", { ascending: false });
  return (data ?? []) as ClientContact[];
}

export async function fetchRecentConcernedParties(supabase: SupabaseClient, siteId: string): Promise<string[]> {
  const { data } = await supabase
    .from("incidents")
    .select("concerned_party")
    .eq("site_id", siteId)
    .not("concerned_party", "is", null)
    .order("created_at", { ascending: false })
    .limit(30);
  const seen: string[] = [];
  (data ?? []).forEach((r: { concerned_party: string | null }) => {
    if (r.concerned_party && !seen.includes(r.concerned_party) && seen.length < 6) seen.push(r.concerned_party);
  });
  return seen;
}

export function incidentStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "draft":
      return { label: "مسودة", className: "bg-gray-100 text-gray-500" };
    case "submitted":
      return { label: "بانتظار المراجعة", className: "bg-amber-50 text-amber-600" };
    case "reviewed":
      return { label: "🔄 رجعت للتعديل", className: "bg-orange-50 text-orange-600" };
    case "approved":
      return { label: "معتمد", className: "bg-emerald-50 text-emerald-600" };
    case "executive_review":
      return { label: "بانتظار الإدارة العليا", className: "bg-red-50 text-red-600" };
    case "sent":
      return { label: "أُرسل للعميل", className: "bg-emerald-50 text-emerald-600" };
    case "archived":
      return { label: "مؤرشف", className: "bg-gray-100 text-gray-500" };
    default:
      return { label: status, className: "bg-gray-100 text-gray-500" };
  }
}

export function severityBadge(code: string | undefined): { className: string } {
  switch (code) {
    case "major":
      return { className: "bg-red-50 text-red-600 border border-red-200" };
    case "moderate":
      return { className: "bg-amber-50 text-amber-600 border border-amber-200" };
    default:
      return { className: "bg-gray-50 text-gray-500 border border-gray-200" };
  }
}

export type DeploymentPoint = { id: string; name: string };

export async function fetchDeploymentPointsForSite(supabase: SupabaseClient, siteId: string): Promise<DeploymentPoint[]> {
  const { data } = await supabase
    .from("deployment_points")
    .select("id, name")
    .eq("site_id", siteId)
    .eq("status", "active")
    .order("name");
  return (data ?? []) as DeploymentPoint[];
}

export type PersonProfile = { name: string; jobTitle: string };

export async function fetchCurrentUserProfile(supabase: SupabaseClient): Promise<PersonProfile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("users")
    .select("id, full_name_ar, job_title")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  if (!data) return null;
  return { name: data.full_name_ar, jobTitle: data.job_title ?? "" };
}

export async function fetchCurrentUserId(supabase: SupabaseClient): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("users").select("id").eq("auth_user_id", user.id).maybeSingle();
  return data?.id ?? null;
}

export async function fetchSiteManagerForSite(
  supabase: SupabaseClient,
  siteId: string
): Promise<{ id: string; name: string; jobTitle: string } | null> {
  const { data: assignment } = await supabase
    .from("user_site_assignments")
    .select("users!inner(id, full_name_ar, job_title, access_role)")
    .eq("site_id", siteId)
    .eq("status", "active")
    .eq("users.access_role", "site_manager")
    .limit(1)
    .maybeSingle<{ users: { id: string; full_name_ar: string; job_title: string | null } | null }>();
  if (assignment?.users) {
    return { id: assignment.users.id, name: assignment.users.full_name_ar, jobTitle: assignment.users.job_title ?? "" };
  }

  const { data: site } = await supabase.from("sites").select("primary_site_manager").eq("id", siteId).maybeSingle();
  if (!site?.primary_site_manager) return null;
  const { data: mgr } = await supabase
    .from("users")
    .select("id, full_name_ar, job_title")
    .eq("id", site.primary_site_manager)
    .maybeSingle();
  if (!mgr) return null;
  return { id: mgr.id, name: mgr.full_name_ar, jobTitle: mgr.job_title ?? "" };
}

export type SiteIncidentDefaults = {
  receiverDisplayName: string;
  projectManagerName: string;
  reporterDefaultTitle: string;
  receiverDisplayTitle: string;
  preparerDefaultName: string;
  preparerDefaultTitle: string;
};
const EMPTY_INCIDENT_DEFAULTS: SiteIncidentDefaults = {
  receiverDisplayName: "",
  projectManagerName: "",
  reporterDefaultTitle: "",
  receiverDisplayTitle: "",
  preparerDefaultName: "",
  preparerDefaultTitle: "",
};

export async function fetchSiteIncidentDefaults(supabase: SupabaseClient, siteId: string): Promise<SiteIncidentDefaults> {
  const { data } = await supabase
    .from("site_incident_defaults")
    .select("receiver_display_name, project_manager_name, reporter_default_title, receiver_display_title, preparer_default_name, preparer_default_title")
    .eq("site_id", siteId)
    .maybeSingle();
  if (!data) return EMPTY_INCIDENT_DEFAULTS;
  return {
    receiverDisplayName: data.receiver_display_name ?? "",
    projectManagerName: data.project_manager_name ?? "",
    reporterDefaultTitle: data.reporter_default_title ?? "",
    receiverDisplayTitle: data.receiver_display_title ?? "",
    preparerDefaultName: data.preparer_default_name ?? "",
    preparerDefaultTitle: data.preparer_default_title ?? "",
  };
}

export async function saveSiteIncidentDefaults(
  supabase: SupabaseClient,
  siteId: string,
  defaults: SiteIncidentDefaults,
  updatedBy: string | null
): Promise<boolean> {
  const { error } = await supabase.from("site_incident_defaults").upsert({
    site_id: siteId,
    receiver_display_name: defaults.receiverDisplayName.trim() || null,
    project_manager_name: defaults.projectManagerName.trim() || null,
    reporter_default_title: defaults.reporterDefaultTitle.trim() || null,
    receiver_display_title: defaults.receiverDisplayTitle.trim() || null,
    preparer_default_name: defaults.preparerDefaultName.trim() || null,
    preparer_default_title: defaults.preparerDefaultTitle.trim() || null,
    updated_at: new Date().toISOString(),
    updated_by: updatedBy,
  });
  return !error;
}

export async function fetchPrimaryClientContact(supabase: SupabaseClient, siteId: string): Promise<ClientContact | null> {
  const contacts = await fetchClientContactsForSite(supabase, siteId);
  return contacts[0] ?? null;
}

export async function fetchLastUsedClientContactId(supabase: SupabaseClient, siteId: string): Promise<string | null> {
  const { data } = await supabase
    .from("incidents")
    .select("client_contact_id")
    .eq("site_id", siteId)
    .not("client_contact_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.client_contact_id ?? null;
}

export function canDeleteIncident(status: string): boolean {
  return !(
    ["sent", "executive_review", "approved"] as string[]
  ).includes(status);
}

export async function deleteIncident(supabase: SupabaseClient, incidentId: string): Promise<{ ok: boolean; message?: string }> {
  const { data: attachments } = await supabase
    .from("attachments")
    .select("file_url")
    .eq("entity_type", "incident")
    .eq("entity_id", incidentId);

  const paths = (attachments ?? [])
    .map((a: { file_url: string }) => a.file_url.split("/incident-photos/")[1])
    .filter((p): p is string => !!p);

  if (paths.length > 0) {
    const { error: storageErr } = await supabase.storage.from("incident-photos").remove(paths);
    if (storageErr) {
      // eslint-disable-next-line no-console
      console.error("deleteIncident: storage cleanup failed:", storageErr.message);
    }
  }

  const { error: attErr } = await supabase.from("attachments").delete().eq("entity_type", "incident").eq("entity_id", incidentId);
  if (attErr) return { ok: false, message: attErr.message };
  const { error: incErr } = await supabase.from("incidents").delete().eq("id", incidentId);
  if (incErr) return { ok: false, message: incErr.message };
  return { ok: true };
}

