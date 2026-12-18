"use client";

import dynamic from "next/dynamic";
import { useEffect,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Bell,Check } from "lucide-react";
import SwipeToDismiss from "./SwipeToDismiss";
import { fetchDismissed,saveDismissed } from "@/lib/utils/notifDismiss";
import type { AppRole } from "./AppHeader";
import { useCapabilities } from "@/lib/utils/useCapabilities";
import type { QueryModule } from "@/lib/utils/execQueries";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";

const ExecQueryThreadModal = dynamic(() => import("@/components/dashboard/ExecQueryThreadModal"), { ssr: false });

type NotifItem = {
  id: string;
  dkey: string;
  title: string;
  sub: string;
  href: string;
  group: string;
  editNoticeId?: string;
  query?: { module: QueryModule; siteId: string | null; refKey: string; contextLabel: string };
  waiveTrainingId?: string;
};

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
}

function shiftAr(code: string | undefined) {
  return code === "SHF-NIGHT" ? "🌙 الوردية الليلية" : "☀️ الوردية النهارية";
}

const MONTH_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
function periodAr(period: string) {
  const [y, m] = period.split("-");
  return `${MONTH_AR[Number(m) - 1] ?? m} ${y}`;
}

const QUERY_MODULE_HREF: Record<string, string> = {
  attendance: "/top-management/attendance",
  incidents: "/top-management/incidents",
  events: "/top-management/daily-events",
  report: "/top-management/report",
};

function DoneButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label="تم — إخفاء الإشعار"
      title="إخفاء"
      className="!w-7 !h-7 shrink-0 ml-2 rounded-full bg-gray-100 hover:bg-brand-lime text-gray-400 hover:text-brand-900 flex items-center justify-center transition-colors active:scale-90"
    >
      <Check className="!w-[14px] !h-[14px]" aria-hidden="true" />
    </button>
  );
}

export default function NotificationBell({ role, dark = false }: { role: AppRole; dark?: boolean }) {
  const router = useRouter();
  const { has: hasCap } = useCapabilities();
  const opcCanApprove = role === "opc" && hasCap("attendance.approve");
  const canReviewMonthly = role === "top_management" && hasCap("monthly_report.review");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const [activeQuery, setActiveQuery] = useState<NotifItem["query"] | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const btnRef = useRef<HTMLButtonElement>(null);
  const [menuPos, setMenuPos] = useState({ top: 0, right: 12 });

  async function loadTodo() {
    if (role === "developer") {
      setItems([]);
      setLoading(false);
      return;
    }

    if (role === "top_management") {
      const supabase = createClient();
      setLoading(true);
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();

        const [queriesRes, editNoticesRes] = await Promise.all([
          supabase.from("exec_queries")
            .select("id, module, site_id, ref_key, context_label, status, updated_at")
            .eq("status", "open")
            .order("updated_at", { ascending: false })
            .limit(20),
          meRow
            ? supabase.from("attendance_edit_notices")
                .select("id, summary, operational_date, shift_label, created_at")
                .eq("target_user_id", meRow.id).eq("is_read", false)
                .order("created_at", { ascending: false }).limit(20)
            : Promise.resolve({ data: [] as unknown[] }),
        ]);

        type QRow = { id: string; module: string; site_id: string | null; ref_key: string; context_label: string; status: string; updated_at: string };
        const queryItems: NotifItem[] = ((queriesRes.data ?? []) as QRow[]).map((r) => ({
          id: `q-${r.id}`,
          dkey: `q-${r.id}:${r.updated_at}`,
          group: "استفسارات بانتظار رد",
          title: "استفسار بانتظار رد",
          sub: r.context_label,
          href: QUERY_MODULE_HREF[r.module] ?? "/top-management/dashboard",
          query: { module: r.module as QueryModule, siteId: r.site_id, refKey: r.ref_key, contextLabel: r.context_label },
        }));

        type NoticeRow = { id: string; summary: string; operational_date: string; shift_label: string; created_at: string };
        const noticeItems: NotifItem[] = ((editNoticesRes.data ?? []) as NoticeRow[]).map((r) => ({
          id: `en-${r.id}`,
          dkey: `en-${r.id}`,
          editNoticeId: r.id,
          group: "تنبيهات تمام معتمد",
          title: "تعديل تمام معتمد",
          sub: `${r.summary} · ${r.shift_label} · ${fmtDate(r.operational_date)}`,
          href: "/top-management/dashboard",
        }));

        let monthlyItems: NotifItem[] = [];
        if (canReviewMonthly) {
          const { data: mrRows } = await supabase
            .from("monthly_reports")
            .select("id, period_month, submitted_at, sites(name_ar), submitter:submitted_by(full_name_ar)")
            .eq("status", "review")
            .order("submitted_at", { ascending: false })
            .limit(20);
          type MRow = { id: string; period_month: string; submitted_at: string | null; sites: { name_ar: string } | null; submitter: { full_name_ar: string | null } | null };
          monthlyItems = ((mrRows ?? []) as unknown as MRow[]).map((r) => ({
            id: `mr-${r.id}`,
            dkey: `mr-${r.id}:${r.submitted_at}`,
            group: "التقرير الشهري",
            title: "تقرير شهري بانتظار مراجعتك",
            sub: `${r.sites?.name_ar ?? "—"} · ${periodAr(r.period_month)}${r.submitter?.full_name_ar ? ` · رفعه ${r.submitter.full_name_ar}` : ""}`,
            href: `/top-management/monthly-report?period=${r.period_month}&report=${r.id}`,
          }));
        }

        setItems([...monthlyItems, ...noticeItems, ...queryItems]);
      } catch {
        setItems([]);
      }
      setLoading(false);
      return;
    }

    const supabase = createClient();
    setLoading(true);

    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", authUser?.id ?? "").maybeSingle();

      let siteIds: string[] = [];
      if (meRow) {
        const { data: asg } = await supabase.from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
        siteIds = (asg ?? []).map((a) => a.site_id);
      }

      if (siteIds.length === 0) { setItems([]); setLoading(false); return; }

      const targetStatuses = role === "opc" ? (opcCanApprove ? ["draft", "submitted"] : ["draft"]) : ["submitted"];
      const { data: rows } = await supabase
        .from("attendance")
        .select("id, status, operational_date, recorded_at, sites(name_ar), shifts(code)")
        .in("site_id", siteIds)
        .in("status", targetStatuses)
        .order("operational_date", { ascending: false })
        .limit(20);

      type Row = { id: string; status: string; operational_date: string; recorded_at: string | null; sites: { name_ar: string } | null; shifts: { code: string } | null };
      const list: NotifItem[] = ((rows ?? []) as unknown as Row[]).map((r) => {
        const needsCorrection = r.status === "draft";
        let pendingSuffix = "";
        if (!needsCorrection && r.recorded_at) {
          const then = new Date(r.recorded_at); then.setHours(0, 0, 0, 0);
          const now = new Date(); now.setHours(0, 0, 0, 0);
          const days = Math.max(0, Math.round((now.getTime() - then.getTime()) / 86400000));
          if (days >= 1) pendingSuffix = ` · معلّق ${days === 1 ? "من يوم" : `من ${days} أيام`}`;
        }
        return {
          id: r.id,
          dkey: `att-${r.id}:${r.status}:${r.recorded_at}`,
          group: "التمام",
          title: needsCorrection ? "أُعيد إليك التمام للتصحيح" : "تمام بانتظار اعتمادك",
          sub: `${r.sites?.name_ar ?? "—"} · ${shiftAr(r.shifts?.code)} · ${fmtDate(r.operational_date)}${pendingSuffix}`,
          href: needsCorrection ? "/opc/attendance" : (role === "opc" ? "/opc/dashboard" : "/site-manager/attendance"),
        };
      });

      const { data: trainingRows } = role === "site_manager"
        ? await supabase
            .from("training_sessions")
            .select("id, site_id, training_type, session_date, custom_topic_text, photos, photos_waived, topic:training_topics_catalog(name_ar), sites(name_ar)")
            .in("site_id", siteIds)
            .eq("photos_waived", false)
            .order("session_date", { ascending: false })
            .limit(30)
        : { data: [] };

      type TrainingRow = {
        id: string; training_type: "field" | "hse"; session_date: string;
        custom_topic_text: string | null; photos: unknown;
        topic: { name_ar: string } | null; sites: { name_ar: string } | null;
      };
      const trainingItems: NotifItem[] = ((trainingRows ?? []) as unknown as TrainingRow[])
        .filter((r) => !Array.isArray(r.photos) || r.photos.length === 0)
        .map((r) => ({
          id: `tr-${r.id}`,
          dkey: `tr-${r.id}`,
          group: "التدريب",
          title: "جلسة تدريب بدون صور",
          sub: `${r.topic?.name_ar ?? r.custom_topic_text ?? "—"} · ${r.sites?.name_ar ?? "—"} · ${fmtDate(r.session_date)}`,
          href: "/site-manager/training",
          waiveTrainingId: r.id,
        }));

      let queryItems: NotifItem[] = [];
      if (role === "site_manager") {
        const { data: qRows } = await supabase
          .from("exec_queries")
          .select("id, module, site_id, ref_key, context_label, status, updated_at")
          .in("site_id", siteIds)
          .eq("status", "open")
          .order("updated_at", { ascending: false })
          .limit(20);
        type QRow = { id: string; module: string; site_id: string | null; ref_key: string; context_label: string; updated_at: string };
        queryItems = ((qRows ?? []) as QRow[]).map((r) => ({
          id: `q-${r.id}`,
          dkey: `q-${r.id}:${r.updated_at}`,
          group: "استفسارات بانتظار رد",
          title: "استفسار من الإدارة العليا",
          sub: r.context_label,
          href: "/site-manager/dashboard",
          query: { module: r.module as QueryModule, siteId: r.site_id, refKey: r.ref_key, contextLabel: r.context_label },
        }));
      }

      let monthlyItems: NotifItem[] = [];
      if (role === "site_manager") {
        const since = new Date(Date.now() - 3 * 86400000).toISOString();
        const { data: mrRows } = await supabase
          .from("monthly_reports")
          .select("id, period_month, status, reviewed_at, sites(name_ar), reviewer:reviewed_by(full_name_ar)")
          .in("site_id", siteIds)
          .or(`status.eq.returned,and(status.eq.approved,reviewed_at.gte.${since})`)
          .order("reviewed_at", { ascending: false })
          .limit(10);
        type MRow = { id: string; period_month: string; status: string; reviewed_at: string | null; sites: { name_ar: string } | null; reviewer: { full_name_ar: string | null } | null };
        monthlyItems = ((mrRows ?? []) as unknown as MRow[]).map((r) => ({
          id: `mrs-${r.id}`,
          dkey: `mrs-${r.id}:${r.status}:${r.reviewed_at}`,
          group: "التقرير الشهري",
          title: r.status === "returned" ? "أعادت الإدارة العليا التقرير الشهري للتعديل" : "تم اعتماد التقرير الشهري",
          sub: `${r.sites?.name_ar ?? "—"} · ${periodAr(r.period_month)}${r.reviewer?.full_name_ar ? ` · ${r.reviewer.full_name_ar}` : ""}`,
          href: "/site-manager/monthly-report",
        }));
      }

      setItems([...monthlyItems, ...list, ...trainingItems, ...queryItems]);
    } catch {
      setItems([]);
    }
    setLoading(false);
  }

  async function loadDismissed() {
    try {
      const res = await fetchDismissed();
      setDismissed((prev) => new Set([...Array.from(prev), ...res.keys]));
    } catch {  }
  }

  async function load() {
    await loadDismissed();
    await loadTodo();
  }

  const hideKeys = (keys: string[]) => setDismissed((prev) => new Set([...Array.from(prev), ...keys]));
  const unhideKeys = (keys: string[]) => setDismissed((prev) => new Set(Array.from(prev).filter((k) => !keys.includes(k))));

  async function dismissTodo(list: NotifItem[]) {
    const keys = list.map((i) => i.dkey);
    hideKeys(keys);
    const noticeIds = list.flatMap((i) => (i.editNoticeId ? [i.editNoticeId] : []));
    if (noticeIds.length) await createClient().from("attendance_edit_notices").update({ is_read: true }).in("id", noticeIds);
    if (!(await saveDismissed(keys))) unhideKeys(keys);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, opcCanApprove, canReviewMonthly]);

  useLiveRefresh({
    name: `notif-bell-${role}`,
    tables:
      role === "top_management" ? ["exec_queries", "attendance_edit_notices", "monthly_reports"]
      : role === "site_manager" ? ["attendance", "training_sessions", "exec_queries", "monthly_reports"]
      : ["attendance", "training_sessions"],
    enabled: true,
    silent: true,
    onRefresh: () => load(),
  });

  function handleToggle() {
    const next = !open;
    if (next && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const maxRight = Math.max(12, window.innerWidth - 288 - 12);
      const right = Math.min(maxRight, Math.max(12, window.innerWidth - r.right));
      setMenuPos({ top: r.bottom + 8, right });
    }
    setOpen(next);
    if (next) load();
  }

  const todoItems = items.filter((i) => !dismissed.has(i.dkey));
  const count = todoItems.length;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={handleToggle}
        className={`relative w-8 h-8 flex items-center justify-center rounded-full transition-colors ${dark ? "hover:bg-white/10" : "hover:bg-brand-50"}`}
        aria-label="الإشعارات"
      >
        <Bell size={18} className={dark ? "text-indigo-200" : "text-brand-500"} />
        {count > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
            {count > 9 ? "9+" : count}
          </span>
        )}
      </button>

      {mounted && open && createPortal(
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div
            className="fixed w-72 max-w-[calc(100vw-24px)] bg-white rounded-xl shadow-lg border border-brand-100 z-[61] max-h-96 overflow-y-auto"
            style={{ top: menuPos.top, right: menuPos.right }}
            dir="rtl"
          >
            <div className="px-4 pt-2.5 pb-2 border-b border-brand-100 text-[11.5px] font-bold text-brand-900">المطلوب منك</div>
            {loading ? (
              <div className="px-4 py-6 text-center text-[11px] text-gray-400">جارٍ التحميل...</div>
            ) : todoItems.length === 0 ? (
              <div className="px-4 py-6 text-center text-[11px] text-gray-400">لا توجد إشعارات جديدة</div>
            ) : (
              <>
              <div className="flex justify-end px-4 py-1.5 border-b border-gray-50">
                <button onClick={() => dismissTodo(todoItems)} className="text-[10px] font-bold text-brand-500 hover:text-brand-900">إخفاء الكل</button>
              </div>
              {Array.from(new Set(todoItems.map((it) => it.group))).map((group) => (
                <div key={group}>
                  <p className="px-4 pt-2.5 pb-1 text-[10px] font-bold text-brand-300">{group}</p>
                  {todoItems.filter((it) => it.group === group).map((it) => (
                    <SwipeToDismiss key={it.dkey} onDismiss={() => dismissTodo([it])}>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={async () => {
                          setOpen(false);
                          if (it.editNoticeId) {
                            const supabase = createClient();
                            await supabase.from("attendance_edit_notices").update({ is_read: true }).eq("id", it.editNoticeId);
                            setItems((prev) => prev.filter((x) => x.id !== it.id));
                          }
                          if (it.query) {
                            setActiveQuery(it.query);
                            return;
                          }
                          router.push(it.href);
                        }}
                        className="flex-1 min-w-0 text-right px-4 py-2.5 hover:bg-brand-50 transition-colors"
                      >
                        <p className="text-[12px] font-semibold text-brand-900">{it.title}</p>
                        <p className="text-[10.5px] text-gray-400 mt-0.5">{it.sub}</p>
                      </button>
                      {it.waiveTrainingId && (
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            const id = it.waiveTrainingId!;
                            setItems((prev) => prev.filter((x) => x.id !== it.id));
                            const supabase = createClient();
                            await supabase.from("training_sessions").update({ photos_waived: true }).eq("id", id);
                          }}
                          className="shrink-0 px-2.5 h-6 rounded-full bg-gray-100 hover:bg-brand-lime text-gray-500 hover:text-brand-900 text-[10px] font-bold transition-colors"
                        >
                          لا حاجة لصور
                        </button>
                      )}
                      <DoneButton onClick={() => dismissTodo([it])} />
                    </div>
                    </SwipeToDismiss>
                  ))}
                </div>
              ))}
              </>
            )}
          </div>
        </>,
        document.body
      )}

      {activeQuery && (
        <ExecQueryThreadModal
          module={activeQuery.module}
          siteId={activeQuery.siteId}
          refKey={activeQuery.refKey}
          contextLabel={activeQuery.contextLabel}
          onClose={() => setActiveQuery(null)}
        />
      )}
    </div>
  );
}
