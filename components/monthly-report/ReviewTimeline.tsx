"use client";

import { useState } from "react";
import { Loader2,Send } from "lucide-react";
import { EVENT_LABEL,fmtDateTimeAr,type ReviewEvent,type ReviewEventKind } from "@/lib/utils/monthlyReportReview";

const DOT: Record<ReviewEventKind, string> = {
  submitted: "bg-brand-sky",
  returned: "bg-amber-400",
  approved: "bg-brand-lime",
  comment: "bg-gray-300",
};

export default function ReviewTimeline({
  events, onComment, placeholder = "اكتب تعليقًا…",
}: {
  events: ReviewEvent[];
  onComment?: (text: string) => Promise<boolean>;
  placeholder?: string;
}) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    const t = text.trim();
    if (!t || !onComment) return;
    setSending(true);
    const ok = await onComment(t);
    setSending(false);
    if (ok) setText("");
  }

  return (
    <div className="flex flex-col gap-3">
      {events.length === 0 ? (
        <p className="text-[12px] text-gray-400">لا توجد أحداث بعد.</p>
      ) : (
        <ol className="flex flex-col">
          {events.map((e, i) => (
            <li key={e.id} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${DOT[e.kind]}`} />
                {i < events.length - 1 && <span className="w-px flex-1 bg-gray-200 my-1" />}
              </div>
              <div className="pb-4 min-w-0 flex-1">
                <p className="text-[12.5px] text-gray-800">
                  <span className="font-semibold">{e.actorName}</span> · {EVENT_LABEL[e.kind]}
                </p>
                <p className="text-[10.5px] text-gray-400 mt-0.5">{fmtDateTimeAr(e.createdAt)}</p>
                {e.message && (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-gray-700 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2 whitespace-pre-wrap">{e.message}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {onComment && (
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            placeholder={placeholder}
            className="flex-1 resize-none text-[13px] bg-white border border-gray-200 rounded-2xl px-3.5 py-2.5 outline-none focus:border-brand-sky"
          />
          <button onClick={send} disabled={!text.trim() || sending} aria-label="إرسال التعليق" className="w-11 h-11 rounded-full bg-brand-900 text-white flex items-center justify-center disabled:opacity-30 active:scale-90 transition-transform shrink-0">
            {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
      )}
    </div>
  );
}
