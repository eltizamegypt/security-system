import type { SupabaseClient } from "@supabase/supabase-js";

export type QueryModule = "attendance" | "incidents" | "events" | "report" | "kpi";

export type ExecQueryMessage = {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
};

export type ExecQuery = {
  id: string;
  module: QueryModule;
  siteId: string | null;
  refKey: string;
  contextLabel: string;
  status: "open" | "answered";
  createdBy: string;
  createdAt: string;
  messages: ExecQueryMessage[];
};

export async function fetchOpenQueryCounts(
  supabase: SupabaseClient,
  module?: QueryModule
): Promise<Record<string, number>> {
  let q = supabase.from("exec_queries").select("site_id, module, ref_key").eq("status", "open");
  if (module) q = q.eq("module", module);
  const { data } = await q;
  const out: Record<string, number> = {};
  (data ?? []).forEach((r: { site_id: string | null; module: string; ref_key: string }) => {
    const key = `${r.module}:${r.site_id ?? "none"}:${r.ref_key}`;
    out[key] = (out[key] ?? 0) + 1;
  });
  return out;
}

export function queryKey(module: QueryModule, siteId: string | null, refKey: string): string {
  return `${module}:${siteId ?? "none"}:${refKey}`;
}

export async function fetchThread(
  supabase: SupabaseClient,
  module: QueryModule,
  siteId: string | null,
  refKey: string
): Promise<ExecQuery[]> {
  let q = supabase
    .from("exec_queries")
    .select("id, module, site_id, ref_key, context_label, status, created_by, created_at")
    .eq("module", module)
    .eq("ref_key", refKey)
    .order("created_at", { ascending: false });
  q = siteId ? q.eq("site_id", siteId) : q.is("site_id", null);
  const { data: queries } = await q;
  const rows = (queries ?? []) as {
    id: string; module: string; site_id: string | null; ref_key: string;
    context_label: string; status: string; created_by: string; created_at: string;
  }[];
  if (rows.length === 0) return [];

  const { data: msgs } = await supabase
    .from("exec_query_messages")
    .select("id, query_id, author_id, body, created_at, users(full_name_ar)")
    .in("query_id", rows.map((r) => r.id))
    .order("created_at", { ascending: true });
  const msgRows = (msgs ?? []) as unknown as {
    id: string; query_id: string; author_id: string; body: string; created_at: string;
    users: { full_name_ar: string } | { full_name_ar: string }[] | null;
  }[];

  return rows.map((r) => ({
    id: r.id,
    module: r.module as QueryModule,
    siteId: r.site_id,
    refKey: r.ref_key,
    contextLabel: r.context_label,
    status: r.status as "open" | "answered",
    createdBy: r.created_by,
    createdAt: r.created_at,
    messages: msgRows
      .filter((m) => m.query_id === r.id)
      .map((m) => {
        const u = Array.isArray(m.users) ? m.users[0] : m.users;
        return { id: m.id, authorId: m.author_id, authorName: u?.full_name_ar ?? "—", body: m.body, createdAt: m.created_at };
      }),
  }));
}

export async function startQuery(
  supabase: SupabaseClient,
  module: QueryModule,
  siteId: string | null,
  refKey: string,
  contextLabel: string,
  authorId: string,
  body: string
): Promise<{ error: string | null }> {
  const { data: q, error } = await supabase
    .from("exec_queries")
    .insert({ module, site_id: siteId, ref_key: refKey, context_label: contextLabel, created_by: authorId, last_message_by: authorId })
    .select("id")
    .single();
  if (error || !q) return { error: error?.message ?? "تعذر إنشاء الاستفسار" };
  const { error: mErr } = await supabase.from("exec_query_messages").insert({ query_id: q.id, author_id: authorId, body });
  return { error: mErr?.message ?? null };
}

export async function replyToQuery(
  supabase: SupabaseClient,
  queryId: string,
  authorId: string,
  body: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("exec_query_messages").insert({ query_id: queryId, author_id: authorId, body });
  return { error: error?.message ?? null };
}
