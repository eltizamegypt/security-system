import type { SupabaseClient } from "@supabase/supabase-js";
import type { MonthlyReportStatus } from "./monthlyReportData";

export const STATUS_LABEL: Record<MonthlyReportStatus, string> = {
  draft: "مسودة",
  review: "بانتظار المراجعة",
  returned: "أُعيد للتعديل",
  approved: "معتمد",
  sent: "مُرسَل",
  archived: "مؤرشف",
};

export type ReviewEventKind = "submitted" | "approved" | "returned" | "comment";

export type ReviewEvent = {
  id: string;
  kind: ReviewEventKind;
  message: string | null;
  createdAt: string;
  actorName: string;
};

export const EVENT_LABEL: Record<ReviewEventKind, string> = {
  submitted: "رُفع للمراجعة",
  approved: "اعتُمد",
  returned: "أُعيد للتعديل",
  comment: "تعليق",
};

export async function fetchReportEvents(supabase: SupabaseClient, reportId: string): Promise<ReviewEvent[]> {
  const { data } = await supabase
    .from("monthly_report_events")
    .select("id, kind, message, created_at, actor:actor_id(full_name_ar)")
    .eq("monthly_report_id", reportId)
    .order("created_at", { ascending: true });
  type Row = { id: string; kind: ReviewEventKind; message: string | null; created_at: string; actor: { full_name_ar: string | null } | null };
  return ((data ?? []) as unknown as Row[]).map((r) => ({
    id: r.id, kind: r.kind, message: r.message, createdAt: r.created_at, actorName: r.actor?.full_name_ar ?? "—",
  }));
}

async function rpc(supabase: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.rpc(fn, args);
  return error || data !== true ? { ok: false, error: error?.message } : { ok: true };
}

export const submitReport = (supabase: SupabaseClient, reportId: string, message?: string) =>
  rpc(supabase, "submit_monthly_report", { p_report_id: reportId, p_message: message ?? null });

export const reviewReport = (supabase: SupabaseClient, reportId: string, action: "approve" | "return" | "comment", message?: string) =>
  rpc(supabase, "review_monthly_report", { p_report_id: reportId, p_action: action, p_message: message ?? null });

export const commentReport = (supabase: SupabaseClient, reportId: string, message: string) =>
  rpc(supabase, "comment_monthly_report", { p_report_id: reportId, p_message: message });

export type SiteReportRow = {
  siteId: string;
  siteName: string;
  reportId: string | null;
  status: MonthlyReportStatus | "none";
  submittedAt: string | null;
  submittedBy: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  lastMessage: { kind: ReviewEventKind; text: string; by: string } | null;
};

export async function fetchMonthReports(supabase: SupabaseClient, year: number, month: number): Promise<SiteReportRow[]> {
  const period = `${year}-${String(month).padStart(2, "0")}`;
  const [{ data: sites }, { data: reports }] = await Promise.all([
    supabase.from("sites").select("id, name_ar").eq("status", "active").order("name_ar"),
    supabase
      .from("monthly_reports")
      .select("id, site_id, status, submitted_at, reviewed_at, submitter:submitted_by(full_name_ar), reviewer:reviewed_by(full_name_ar)")
      .eq("period_month", period),
  ]);

  type R = {
    id: string; site_id: string; status: MonthlyReportStatus; submitted_at: string | null; reviewed_at: string | null;
    submitter: { full_name_ar: string | null } | null; reviewer: { full_name_ar: string | null } | null;
  };
  const repBySite = new Map(((reports ?? []) as unknown as R[]).map((r) => [r.site_id, r]));

  const ids = Array.from(repBySite.values()).map((r) => r.id);
  const lastByReport = new Map<string, SiteReportRow["lastMessage"]>();
  if (ids.length > 0) {
    const { data: ev } = await supabase
      .from("monthly_report_events")
      .select("monthly_report_id, kind, message, created_at, actor:actor_id(full_name_ar)")
      .in("monthly_report_id", ids)
      .not("message", "is", null)
      .order("created_at", { ascending: false });
    type E = { monthly_report_id: string; kind: ReviewEventKind; message: string | null; actor: { full_name_ar: string | null } | null };
    for (const e of (ev ?? []) as unknown as E[]) {
      if (!lastByReport.has(e.monthly_report_id) && e.message) lastByReport.set(e.monthly_report_id, { kind: e.kind, text: e.message, by: e.actor?.full_name_ar ?? "—" });
    }
  }

  return ((sites ?? []) as { id: string; name_ar: string }[]).map((s) => {
    const r = repBySite.get(s.id);
    return {
      siteId: s.id,
      siteName: s.name_ar,
      reportId: r?.id ?? null,
      status: r?.status ?? "none",
      submittedAt: r?.submitted_at ?? null,
      submittedBy: r?.submitter?.full_name_ar ?? null,
      reviewedAt: r?.reviewed_at ?? null,
      reviewedBy: r?.reviewer?.full_name_ar ?? null,
      lastMessage: r ? lastByReport.get(r.id) ?? null : null,
    };
  });
}

export function fmtDateTimeAr(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
  const time = d.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  return `${date} · ${time}`;
}
