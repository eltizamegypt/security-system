import type { SupabaseClient } from "@supabase/supabase-js";

export type Pkg = {
  id: string;
  code: string;
  name: string;
  description: string;
  audience: string;
  isSystem: boolean;
  sort: number;
  caps: Set<string>;
  members: number;
};

export type Person = {
  type: "user" | "operator";
  id: string;
  name: string;
  subtitle: string;
  group: "operating_company" | "site_manager" | "top_management" | "developer" | "operator";
  audience: string;
  packageId: string | null;
  active: boolean;
  keys: Set<string>;
  siteScopedKeys: Set<string>;
  overrides: Map<string, "grant" | "deny">;
  siteName?: string;
  sitesCount?: number;
  sharedAccount?: boolean;
};

export type AuditRow = {
  id: number;
  at: string;
  actor: string;
  subject: string;
  subjectType: string;
  action: string;
  detail: Record<string, unknown> | null;
};

export type AccessData = { people: Person[]; packages: Pkg[] };

const ROLE_AR: Record<string, string> = {
  operating_company: "حساب شركة التشغيل",
  site_manager: "مدير موقع",
  top_management: "إدارة عليا",
  developer: "مطوّر",
};
export const OPERATOR_ROLE_AR: Record<string, string> = { manager: "مدير تشغيل", supervisor: "مشرف تشغيل" };

export async function loadAccessData(supabase: SupabaseClient): Promise<AccessData> {
  const [pk, pkc, usr, asg, ops, ucap, ocap, ovr] = await Promise.all([
    supabase.from("permission_packages").select("id, code, name_ar, description_ar, audience, is_system, sort_order").order("sort_order"),
    supabase.from("permission_package_caps").select("package_id, capability_key"),
    supabase.from("users").select("id, full_name, full_name_ar, access_role, job_title, status, package_id").eq("status", "active"),
    supabase.from("user_site_assignments").select("user_id, sites(name_ar)").eq("status", "active"),
    supabase.from("site_operators").select("id, full_name, role, active, package_id, site_id, sites(name_ar)"),
    supabase.from("user_capabilities").select("user_id, capability_key, site_id").eq("enabled", true),
    supabase.from("operator_capabilities").select("operator_id, capability_key"),
    supabase.from("permission_overrides").select("subject_type, subject_id, capability_key, effect"),
  ]);

  const capsByPkg = new Map<string, Set<string>>();
  for (const r of (pkc.data ?? []) as { package_id: string; capability_key: string }[]) {
    if (!capsByPkg.has(r.package_id)) capsByPkg.set(r.package_id, new Set());
    capsByPkg.get(r.package_id)!.add(r.capability_key);
  }

  const users = (usr.data ?? []) as { id: string; full_name: string; full_name_ar: string | null; access_role: string; job_title: string | null; package_id: string | null }[];
  type Op = { id: string; full_name: string; role: string; active: boolean; package_id: string | null; site_id: string; sites: { name_ar: string } | null };
  const operators = (ops.data ?? []) as unknown as Op[];

  const memberCount = new Map<string, number>();
  for (const u of users) if (u.package_id) memberCount.set(u.package_id, (memberCount.get(u.package_id) ?? 0) + 1);
  for (const o of operators) if (o.package_id && o.active) memberCount.set(o.package_id, (memberCount.get(o.package_id) ?? 0) + 1);

  const packages: Pkg[] = ((pk.data ?? []) as { id: string; code: string; name_ar: string; description_ar: string | null; audience: string; is_system: boolean; sort_order: number }[]).map((p) => ({
    id: p.id, code: p.code, name: p.name_ar, description: p.description_ar ?? "", audience: p.audience,
    isSystem: p.is_system, sort: p.sort_order, caps: capsByPkg.get(p.id) ?? new Set(), members: memberCount.get(p.id) ?? 0,
  }));

  const siteNamesByUser = new Map<string, string[]>();
  for (const a of (asg.data ?? []) as unknown as { user_id: string; sites: { name_ar: string } | null }[]) {
    if (!a.sites) continue;
    if (!siteNamesByUser.has(a.user_id)) siteNamesByUser.set(a.user_id, []);
    siteNamesByUser.get(a.user_id)!.push(a.sites.name_ar);
  }

  const globalKeys = new Map<string, Set<string>>();
  const scopedKeys = new Map<string, Set<string>>();
  for (const r of (ucap.data ?? []) as { user_id: string; capability_key: string; site_id: string | null }[]) {
    const m = r.site_id === null ? globalKeys : scopedKeys;
    if (!m.has(r.user_id)) m.set(r.user_id, new Set());
    m.get(r.user_id)!.add(r.capability_key);
  }
  const opKeys = new Map<string, Set<string>>();
  for (const r of (ocap.data ?? []) as { operator_id: string; capability_key: string }[]) {
    if (!opKeys.has(r.operator_id)) opKeys.set(r.operator_id, new Set());
    opKeys.get(r.operator_id)!.add(r.capability_key);
  }
  const ovrBy = new Map<string, Map<string, "grant" | "deny">>();
  for (const r of (ovr.data ?? []) as { subject_type: string; subject_id: string; capability_key: string; effect: "grant" | "deny" }[]) {
    const k = `${r.subject_type}:${r.subject_id}`;
    if (!ovrBy.has(k)) ovrBy.set(k, new Map());
    ovrBy.get(k)!.set(r.capability_key, r.effect);
  }

  const sitesWithOperators = new Set(operators.filter((o) => o.active).map((o) => o.site_id));
  const people: Person[] = [];

  for (const u of users) {
    const sites = siteNamesByUser.get(u.id) ?? [];
    const g = globalKeys.get(u.id) ?? new Set<string>();
    const scoped = new Set(Array.from(scopedKeys.get(u.id) ?? new Set<string>()).filter((k) => !g.has(k)));
    const isShared = u.access_role === "operating_company" && operators.some((o) => o.active && sites.includes(o.sites?.name_ar ?? ""));
    people.push({
      type: "user", id: u.id, name: u.full_name_ar || u.full_name,
      subtitle: [ROLE_AR[u.access_role] ?? u.access_role, sites.length ? `${sites.length} موقع` : ""].filter(Boolean).join(" · "),
      group: (u.access_role as Person["group"]), audience: u.access_role,
      packageId: u.package_id, active: true, keys: g, siteScopedKeys: scoped,
      overrides: ovrBy.get(`user:${u.id}`) ?? new Map(), sitesCount: sites.length, sharedAccount: isShared,
    });
  }
  void sitesWithOperators;
  for (const o of operators) {
    people.push({
      type: "operator", id: o.id, name: o.full_name,
      subtitle: `${OPERATOR_ROLE_AR[o.role] ?? o.role}${o.active ? "" : " · موقوف"}`,
      group: "operator", audience: "operating_company", packageId: o.package_id, active: o.active,
      keys: opKeys.get(o.id) ?? new Set(), siteScopedKeys: new Set(),
      overrides: ovrBy.get(`operator:${o.id}`) ?? new Map(), siteName: o.sites?.name_ar ?? "",
    });
  }
  return { people, packages };
}

export async function loadAudit(supabase: SupabaseClient, limit = 120): Promise<AuditRow[]> {
  const { data } = await supabase
    .from("permission_audit_log")
    .select("id, at, actor_name, subject_name, subject_type, action, detail")
    .order("at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as { id: number; at: string; actor_name: string | null; subject_name: string | null; subject_type: string | null; action: string; detail: Record<string, unknown> | null }[]).map((r) => ({
    id: r.id, at: r.at, actor: r.actor_name ?? "—", subject: r.subject_name ?? "—", subjectType: r.subject_type ?? "", action: r.action, detail: r.detail,
  }));
}

type Res = { error: string | null };
const wrap = async (p: PromiseLike<{ error: { message: string } | null }>): Promise<Res> => {
  const { error } = await p;
  return { error: error?.message ?? null };
};

export const setPackage = (s: SupabaseClient, type: "user" | "operator", id: string, pkg: string | null) =>
  wrap(s.rpc("perm_set_package", { p_type: type, p_id: id, p_package: pkg }));
export const setOverride = (s: SupabaseClient, type: "user" | "operator", id: string, key: string, effect: "grant" | "deny" | "inherit") =>
  wrap(s.rpc("perm_set_override", { p_type: type, p_id: id, p_key: key, p_effect: effect }));
export const setPackageCaps = (s: SupabaseClient, pkg: string, keys: string[]) =>
  wrap(s.rpc("perm_package_set_caps", { p_package: pkg, p_keys: keys }));
export const updatePackage = (s: SupabaseClient, pkg: string, name: string, desc: string) =>
  wrap(s.rpc("perm_update_package", { p_package: pkg, p_name: name, p_desc: desc }));
export const deletePackage = (s: SupabaseClient, pkg: string) => wrap(s.rpc("perm_delete_package", { p_package: pkg }));
export async function createPackage(s: SupabaseClient, name: string, desc: string, audience: string, copyFrom: string | null) {
  const { data, error } = await s.rpc("perm_create_package", { p_name: name, p_desc: desc, p_audience: audience, p_copy_from: copyFrom });
  return { id: (data as string | null) ?? null, error: error?.message ?? null };
}

export function overrideState(p: Person, key: string): "grant" | "deny" | null {
  return p.overrides.get(key) ?? null;
}

export function nextEffect(p: Person, pkg: Pkg | undefined, key: string): "grant" | "deny" | "inherit" {
  const wantOn = !p.keys.has(key);
  if (!pkg) return wantOn ? "grant" : "inherit";
  const pkgHas = pkg.caps.has(key);
  if (wantOn === pkgHas) return "inherit";
  return wantOn ? "grant" : "deny";
}

const ACTION_AR: Record<string, string> = {
  package_set: "عيّن حزمة",
  package_removed: "أزال الحزمة عن",
  override: "عدّل صلاحية",
  package_caps: "عدّل محتوى الحزمة",
  package_created: "أنشأ حزمة",
  package_renamed: "عدّل بيانات الحزمة",
  package_deleted: "حذف الحزمة",
};
export function describeAudit(r: AuditRow, capLabel: (k: string) => string): string {
  const base = ACTION_AR[r.action] ?? r.action;
  const d = r.detail ?? {};
  if (r.action === "override") {
    const eff = d.effect === "grant" ? "منح" : d.effect === "deny" ? "منع" : "أعاد للحزمة";
    return `${base}: ${eff} «${capLabel(String(d.key ?? ""))}» — ${r.subject}`;
  }
  if (r.action === "package_set") return `${base} «${String(d.package ?? "")}» — ${r.subject}`;
  if (r.action === "package_caps") return `${base} «${r.subject}» (${String(d.count ?? 0)} صلاحية)`;
  return `${base} ${r.subject}`;
}
