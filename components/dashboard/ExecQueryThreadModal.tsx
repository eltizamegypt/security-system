"use client";

import { useEffect,useState } from "react";
import { createPortal } from "react-dom";
import { Check,Send,X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { getCurrentAppUser } from "@/lib/utils/dailyEvents";
import { useLiveRefresh } from "@/lib/utils/useLiveRefresh";
import {
fetchThread,
startQuery,
replyToQuery,
type QueryModule,
type ExecQuery,
} from "@/lib/utils/execQueries";

export default function ExecQueryThreadModal({
  module,
  siteId,
  refKey = "site",
  contextLabel,
  onClose,
}: {
  module: QueryModule;
  siteId: string | null;
  refKey?: string;
  contextLabel: string;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [thread, setThread] = useState<ExecQuery | null>(null);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const { can } = useScreenAccess();
  const canSend = can("queries.send");
  const [me, setMe] = useState<{ id: string; nameAr: string } | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const supabase = createClient();
      const [meRow, all] = await Promise.all([
        getCurrentAppUser(supabase),
        fetchThread(supabase, module, siteId, refKey),
      ]);
      setMe(meRow);
      setThread(all[0] ?? null);
      setLoading(false);
    })();
  }, [module, siteId, refKey]);

  useLiveRefresh({
    name: "exec-query-thread",
    tables: thread
      ? [{ table: "exec_query_messages", filter: `query_id=eq.${thread.id}` }, { table: "exec_queries", filter: `id=eq.${thread.id}` }]
      : [{ table: "exec_queries" }],
    onRefresh: async () => {
      const all = await fetchThread(createClient(), module, siteId, refKey);
      setThread(all[0] ?? null);
    },
  });

  async function send() {
    const text = body.trim();
    if (!text || !me) return;
    setSending(true);
    const supabase = createClient();
    if (thread) {
      await replyToQuery(supabase, thread.id, me.id, text);
    } else {
      await startQuery(supabase, module, siteId, refKey, contextLabel, me.id, text);
    }
    const all = await fetchThread(supabase, module, siteId, refKey);
    setThread(all[0] ?? null);
    setBody("");
    setSending(false);
  }

  if (typeof document === "undefined") return null;

  return createPortal(
    <div dir="rtl" className="fixed inset-0 z-[75] flex items-end justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/55" />
      <div
        className="relative w-full max-w-md bg-white rounded-t-2xl max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 shrink-0">
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-brand-900 truncate">{contextLabel}</p>
            {thread && (
              <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                thread.status === "open" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"
              }`}>
                {thread.status === "open" ? "بانتظار رد" : "تم الرد"}
              </span>
            )}
          </div>
          <button onClick={onClose} aria-label="إغلاق" className="w-8 h-8 rounded-full bg-red-500 text-white flex items-center justify-center shrink-0">
            <X size={15} strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {loading ? (
            <p className="text-xs text-gray-400 text-center py-6">جارٍ التحميل...</p>
          ) : !thread ? (
            <p className="text-xs text-gray-400 text-center py-6">مفيش استفسارات على البند ده لسه</p>
          ) : (
            thread.messages.map((m) => (
              <div key={m.id} className="flex gap-2">
                <div className="w-7 h-7 rounded-full bg-brand-sky-soft flex items-center justify-center text-[10px] font-bold text-brand-sky-dark shrink-0">
                  {m.authorName?.slice(0, 2) ?? "—"}
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-gray-500">{m.authorName}</p>
                  <p className="text-[13px] text-brand-900 bg-gray-50 rounded-xl px-2.5 py-1.5 mt-0.5">{m.body}</p>
                </div>
              </div>
            ))
          )}
        </div>

        {canSend && (<div className="flex items-center gap-2 px-3 py-2.5 border-t border-gray-100 shrink-0">
          <input
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !sending) send(); }}
            placeholder="اكتب سؤالك أو ردك"
            className="flex-1 text-[13px] px-3 py-2 rounded-xl bg-gray-50 border border-gray-100 focus:outline-none"
          />
          <button
            onClick={send}
            disabled={sending || !body.trim()}
            aria-label="إرسال"
            className="w-9 h-9 rounded-full bg-brand-900 text-white flex items-center justify-center disabled:opacity-40 shrink-0"
          >
            {sending ? <Check size={15} /> : <Send size={15} />}
          </button>
        </div>)}
      </div>
    </div>,
    document.body
  );
}
