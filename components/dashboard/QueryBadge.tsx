"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { MessageCircle } from "lucide-react";
import type { QueryModule } from "@/lib/utils/execQueries";

const ExecQueryThreadModal = dynamic(() => import("@/components/dashboard/ExecQueryThreadModal"), { ssr: false });

export default function QueryBadge({
  module,
  siteId,
  refKey = "site",
  contextLabel,
  count = 0,
  dark = true,
}: {
  module: QueryModule;
  siteId: string | null;
  refKey?: string;
  contextLabel: string;
  count?: number;
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { can } = useScreenAccess();
  if (!can("queries.view")) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={`استفسار — ${contextLabel}`}
        className={`relative w-7 h-7 rounded-full flex items-center justify-center active:scale-90 transition-all shrink-0 ${
          dark
            ? "bg-white/15 text-white hover:bg-brand-lime hover:text-brand-900"
            : "bg-brand-900/10 text-brand-900 hover:bg-brand-900 hover:text-white"
        }`}
      >
        <MessageCircle size={14} />
        {count > 0 && (
          <span className="absolute -top-1 -left-1 min-w-[15px] h-[15px] px-[3px] rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
            {count}
          </span>
        )}
      </button>

      {open && (
        <ExecQueryThreadModal
          module={module}
          siteId={siteId}
          refKey={refKey}
          contextLabel={contextLabel}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
