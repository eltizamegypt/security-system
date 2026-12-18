"use client";

import Link from "next/link";
import { useScreenAccess } from "@/lib/access/useScreenAccess";
import type { ReactNode } from "react";

export type DashTone = "lime" | "sky" | "navy";

const TONES: Record<DashTone, { bg: string; text: string; ring: string }> = {
  lime: { bg: "bg-brand-lime-soft", text: "text-brand-lime-dark", ring: "border-brand-lime/50" },
  sky:  { bg: "bg-brand-sky-soft",  text: "text-brand-sky-dark",  ring: "border-brand-sky/50" },
  navy: { bg: "bg-brand-50",        text: "text-brand-700",       ring: "border-brand-200" },
};

interface Props {
  title: string;
  desc: string;
  icon: ReactNode;
  href?: string;
  tone?: DashTone;
  soon?: boolean;
}

export default function DashCard({ title, desc, icon, href, tone = "navy", soon = false }: Props) {
  const t = TONES[tone];
  const { canSeeHref } = useScreenAccess();
  if (href && !soon && !canSeeHref(href)) return null;

  const inner = (
    <>
      <div className="flex items-center justify-center h-11 shrink-0" aria-hidden="true">
        <div className={`w-8 h-8 rotate-45 rounded-lg border ${t.bg} ${t.ring} flex items-center justify-center`}>
          <div className={`-rotate-45 ${soon ? "text-brand-300" : t.text}`}>{icon}</div>
        </div>
      </div>
      <div className="text-center px-2.5 pb-3 pt-0.5">
        <div className="flex items-center justify-center gap-1.5">
          <h3 className={`text-[13px] font-bold ${soon ? "text-brand-300" : "text-brand-900"}`}>{title}</h3>
          {soon && (
            <span className="text-[9px] font-bold bg-brand-surface text-brand-400 px-1.5 py-0.5 rounded-full">
              قريبًا
            </span>
          )}
        </div>
        <p className={`text-[10.5px] mt-0.5 leading-snug ${soon ? "text-brand-200" : "text-gray-500"}`}>{desc}</p>
      </div>
    </>
  );

  const ghostDiamonds = (
    <div className="absolute inset-0 overflow-hidden rounded-2xl pointer-events-none" aria-hidden="true">
      <div className="absolute -left-3 -top-3 w-14 h-14 rotate-45 rounded-lg bg-brand-900/[0.04]" />
      <div className="absolute -right-4 -bottom-4 w-16 h-16 rotate-45 rounded-lg bg-brand-900/[0.04]" />
    </div>
  );

  if (soon || !href) {
    return (
      <div
        aria-disabled="true"
        className="relative bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 select-none cursor-default overflow-hidden"
      >
        {ghostDiamonds}
        {inner}
      </div>
    );
  }

  return (
    <Link
      href={href}
      className="relative block bg-gradient-to-l from-brand-sky-soft to-brand-lime-soft rounded-2xl border border-brand-900 pt-2.5 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all overflow-hidden"
    >
      {ghostDiamonds}
      {inner}
    </Link>
  );
}
