"use client";

import { useEffect,useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useHeaderHeight } from "@/lib/utils/useHeaderHeight";
import { useImpersonationOffset } from "@/lib/utils/useImpersonationOffset";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";

type MgmtLevel = "ops" | "fm" | "ceo";

const LEVEL_COLOR: Record<MgmtLevel, { bg: string; text: string }> = {
  ops: { bg: "rgba(255,255,255,0.9)", text: "#13182B" },
  fm: { bg: "#CEDA51", text: "#13182B" },
  ceo: { bg: "#7EC6EE", text: "#13182B" },
};

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function TmWelcome() {
  const { navH } = useHeaderHeight();
  const impH = useImpersonationOffset();
  const [name, setName] = useState("");
  const [level, setLevel] = useState<MgmtLevel>("ops");
  const [jobTitle, setJobTitle] = useState<string | null>(null);
  const [intro, setIntro] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const { data } = await supabase
        .from("users")
        .select("full_name, full_name_ar, mgmt_level, job_title, intro_text, profile_photo")
        .eq("auth_user_id", user.id)
        .maybeSingle();
      if (data) {
        setName((data.full_name as string | null) || (data.full_name_ar as string | null) || "");
        setLevel((data.mgmt_level as MgmtLevel | null) ?? "ops");
        setJobTitle((data.job_title as string | null) ?? null);
        setIntro((data.intro_text as string | null) ?? null);
        setPhoto((data.profile_photo as string | null) ?? null);
      }
      setLoading(false);
    })();
  }, []);

  const color = LEVEL_COLOR[level];

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#0a0e1a] md:flex md:justify-center">
      <style>{`
        @keyframes tmWelcomeShift { 0%{background-position:0% 30%} 50%{background-position:100% 70%} 100%{background-position:0% 30%} }
        @keyframes tmDiamondFloat { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-6px)} }
      `}</style>

      <div
        className="relative h-full w-full md:max-w-[430px] md:border-x md:border-white/[0.06] overflow-hidden"
        style={{
          background: "linear-gradient(115deg,#0c1120,#13182B 30%,#1c3350 55%,#2a5f52 75%,#13182B)",
          backgroundSize: "220% 220%",
          animation: "tmWelcomeShift 16s ease-in-out infinite",
        }}
      >
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.24]"
            style={{ filter: "grayscale(35%)" }}
          />
        )}

        <div className="absolute rounded-full" style={{ top: -60, left: -40, width: 220, height: 220, background: "radial-gradient(circle,rgba(126,198,238,0.35),transparent 70%)" }} />
        <div className="absolute rounded-full" style={{ bottom: 140, right: -60, width: 260, height: 260, background: "radial-gradient(circle,rgba(206,218,81,0.28),transparent 70%)" }} />
        <div className="absolute flex gap-1.5" style={{ bottom: 130, left: 24, opacity: 0.15, animation: "tmDiamondFloat 6s ease-in-out infinite" }}>
          <span style={{ width: 26, height: 26, background: "#7EC6EE", borderRadius: 5, transform: "rotate(45deg)" }} />
          <span style={{ width: 26, height: 26, background: "#CEDA51", borderRadius: 5, transform: "rotate(45deg)" }} />
        </div>

      <div className="relative flex flex-col h-full" style={{ paddingTop: `calc(env(safe-area-inset-top) + 20px + ${impH}px)`, paddingBottom: level === "ops" ? 108 : navH + 24 }}>
        <div className="px-5 flex items-center justify-between shrink-0" dir="rtl">
          <img src="/eltizam-logo-white.svg" alt="Eltizam" className="h-12 w-auto object-contain opacity-90" />
          <div style={{ textAlign: "left" }}>
            <p className="text-lg text-white leading-tight" style={{ fontWeight: 500 }}>Eltizam Egypt</p>
            <p className="text-xs text-white/50 tracking-wide leading-tight mt-0.5">SECURITY MANAGEMENT</p>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 flex flex-col justify-end px-4 pb-4 pt-6">
          <div
            className="rounded-2xl flex flex-col overflow-hidden"
            style={{
              maxHeight: "56%",
              background: "rgba(255,255,255,0.08)",
              backdropFilter: "blur(14px)",
              WebkitBackdropFilter: "blur(14px)",
              border: "1px solid rgba(255,255,255,0.14)",
            }}
          >
            <div className="px-[18px] pt-[18px] pb-1 shrink-0" style={{ textAlign: "left" }}>
              {jobTitle && (
                <span className="inline-block text-[10.5px] font-medium px-3 py-1 rounded-full" dir="ltr" style={{ background: color.bg, color: color.text }}>
                  {jobTitle}
                </span>
              )}
              <p dir="ltr" className="text-xl text-white mt-2.5" style={{ fontWeight: 500 }}>
                {loading ? "..." : `${greeting()}${name ? `, ${name}` : ""}`}
              </p>
            </div>
            <div className="px-[18px] pb-[18px] pt-2 overflow-y-auto min-h-0">
              {intro ? (
                <p dir="auto" className="text-[12.5px] leading-7 text-white/70">{intro}</p>
              ) : (
                <p dir="rtl" className="text-[12.5px] leading-7 text-white/40">لسه محدّدتش نبذة تعريفية — من «الإعدادات ← الملف الشخصي».</p>
              )}
            </div>
          </div>
        </div>
      </div>
      </div>

      {level !== "ceo" && (
        <Link
          href="/top-management/dashboard/live"
          aria-label="ابدأ"
          className="fixed z-50 flex flex-col items-center justify-center gap-2 rounded-full bg-gradient-to-br from-brand-700 to-brand-900 shadow-[0_8px_30px_-8px_rgba(15,23,42,0.45)] border border-white/10 active:scale-90 transition-transform"
          style={{ width: 84, height: 84, left: "50%", transform: "translateX(-50%)", bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
        >
          <span className="text-[10px] font-bold text-white leading-none" style={{ letterSpacing: "0.06em" }}>START</span>
          <BrandDiamonds size={12} />
        </Link>
      )}
    </div>
  );
}
