"use client";

import { useState,useEffect,useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import { useActiveShift } from "@/lib/utils/useActiveShift";
import { useImpersonationOffset } from "@/lib/utils/useImpersonationOffset";
import { ChevronRight,LogOut,Settings,RefreshCw,KeyRound,Network,Menu } from "lucide-react";
import NotificationBell from "./NotificationBell";
import UserSettingsModal from "./UserSettingsModal";
import OrgStructurePopup from "@/components/dashboard/OrgStructurePopup";
import { fetchSiteBoth,type SiteBoth } from "@/lib/utils/orgStructure";
import { useActiveOperatorControls } from "@/components/opc/ActiveOperatorProvider";
import { BrandDiamonds } from "./BrandDiamonds";
import AllScreensSheet from "./AllScreensSheet";
import { useTopManagementFullNavItems } from "@/lib/nav/topManagementMoreItems";

export type AppRole = "opc" | "site_manager" | "top_management" | "developer";

const ROLE_META: Record<AppRole, { base: string }> = {
  top_management: { base: "/top-management" },
  site_manager:   { base: "/site-manager" },
  opc:            { base: "/opc" },
  developer:      { base: "/developer" },
};

const STAR_POSITIONS = [
  { size: 3.5, right: 8, top: 4, dur: 2.2, delay: 0 },
  { size: 2.5, right: 28, top: 12, dur: 2.6, delay: 0.4 },
  { size: 3, right: 46, top: 6, dur: 2.4, delay: 1.1 },
  { size: 2.5, right: 16, top: 22, dur: 3, delay: 0.7 },
  { size: 2, right: 60, top: 16, dur: 2.8, delay: 1.5 },
  { size: 2.5, right: 78, top: 8, dur: 2.5, delay: 0.9 },
  { size: 2, right: 95, top: 20, dur: 3.2, delay: 0.2 },
  { size: 3, right: 115, top: 3, dur: 2.3, delay: 1.8 },
  { size: 1.8, right: 135, top: 14, dur: 2.9, delay: 0.5 },
  { size: 2.5, right: 155, top: 9, dur: 2.6, delay: 1.3 },
  { size: 1.8, right: 175, top: 19, dur: 3.1, delay: 0.1 },
  { size: 2, right: 5, top: 24, dur: 2.7, delay: 1.6 },
];

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export { BrandDiamonds };

export default function AppHeader({ user, role, mgmtLevel }: { user: User; role: AppRole; mgmtLevel?: "ops" | "fm" | "ceo" }) {
  const pathname = usePathname();
  const noBottomNav = role === "top_management" && (mgmtLevel === "ops" || mgmtLevel === "fm");
  const [allScreensOpen, setAllScreensOpen] = useState(false);
  const fullNavItems = useTopManagementFullNavItems();
  const [userOpen, setUserOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [fullName, setFullName] = useState("");
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const shift = useActiveShift();
  const impH = useImpersonationOffset();

  const { operator, impersonating: opImpersonating, switchOperator, changePin } = useActiveOperatorControls();
  const roleAr = operator?.role === "manager" ? "مدير تشغيل" : "مشرف";

  const [orgSites, setOrgSites] = useState<{ id: string; name: string }[]>([]);
  const [orgOpen, setOrgOpen] = useState(false);
  const [orgSiteId, setOrgSiteId] = useState<string | null>(null);
  const [orgData, setOrgData] = useState<SiteBoth | null>(null);
  useEffect(() => {
    if (role !== "site_manager") return;
    const supabase = createClient();
    (async () => {
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user.id).maybeSingle();
      if (!me) return;
      const { data: rows } = await supabase
        .from("user_site_assignments").select("site_id, sites(name_ar)")
        .eq("user_id", me.id).eq("status", "active");
      const list = (rows ?? []).map((r) => {
        const s = (r as { sites: { name_ar: string } | { name_ar: string }[] | null }).sites;
        return { id: (r as { site_id: string }).site_id, name: (Array.isArray(s) ? s[0]?.name_ar : s?.name_ar) ?? "—" };
      });
      setOrgSites(list);
    })();
  }, [role, user.id]);
  useEffect(() => {
    if (!orgSiteId) { setOrgData(null); return; }
    fetchSiteBoth(createClient(), orgSiteId).then(setOrgData);
  }, [orgSiteId]);
  function openOrg() {
    setOrgOpen(true);
    if (orgSites.length === 1) setOrgSiteId(orgSites[0].id);
  }
  function closeOrg() {
    setOrgOpen(false);
    if (orgSites.length > 1) setOrgSiteId(null);
  }
  const OrgBtn = orgSites.length > 0 ? (
    <button onClick={openOrg} aria-label="الهيكل التنظيمي"
      className="w-[18px] h-[18px] rounded-full hover:bg-white/10 flex items-center justify-center text-white/85 transition-colors shrink-0">
      <Network size={13} aria-hidden="true" />
    </button>
  ) : null;
  const orgOverlay = orgOpen ? (
    <>
      {orgSites.length > 1 && !orgSiteId && (
        <div className="fixed inset-0 z-[64] flex items-center justify-center p-4" onClick={closeOrg}>
          <div className="absolute inset-0 bg-black/50" />
          <div dir="rtl" className="relative w-full max-w-[340px] bg-white rounded-2xl p-3" onClick={(e) => e.stopPropagation()}>
            <p className="text-[12px] font-bold text-brand-900 mb-2 px-1">اختر الموقع</p>
            <div className="max-h-[60vh] overflow-y-auto">
              {orgSites.map((s) => (
                <button key={s.id} onClick={() => setOrgSiteId(s.id)}
                  className="w-full text-right px-3 py-2.5 rounded-lg text-[13px] hover:bg-gray-50 text-gray-700">
                  {s.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {orgSiteId && (
        <OrgStructurePopup
          siteName={orgSites.find((s) => s.id === orgSiteId)?.name ?? ""}
          siteId={orgSiteId}
          data={orgData}
          onClose={closeOrg}
        />
      )}
    </>
  ) : null;

  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const avatarBtnRef = useRef<HTMLButtonElement>(null);
  const [userMenuPos, setUserMenuPos] = useState({ top: 0, left: 0 });
  function toggleUserMenu() {
    if (!userOpen && avatarBtnRef.current) {
      const r = avatarBtnRef.current.getBoundingClientRect();
      const left = Math.min(r.left, window.innerWidth - 224 - 12);
      setUserMenuPos({ top: r.bottom + 8, left: Math.max(12, left) });
    }
    setUserOpen((o) => !o);
  }

  useEffect(() => {
    lastY.current = window.scrollY;
    let throttled = false;
    function decide() {
      const y = window.scrollY;
      const diff = y - lastY.current;
      if (y < 32) setHidden(false);
      else if (diff > 30) setHidden(true);
      else if (diff < -30) setHidden(false);
      lastY.current = y;
      throttled = false;
    }
    function onScroll() {
      if (throttled) return;
      throttled = true;
      setTimeout(decide, 120);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const meta = ROLE_META[role];
  const dashboard = `${meta.base}/dashboard`;
  const onDashboard = pathname.startsWith(dashboard);
  const isNight = shift.code !== "day";

  const isFoundationSubpage = pathname.startsWith("/developer/foundation/");
  const backHref = isFoundationSubpage ? "/developer/foundation" : dashboard;

  useEffect(() => {
    const supabase = createClient();
    supabase.from("users").select("full_name, full_name_ar").eq("auth_user_id", user.id).maybeSingle()
      .then(({ data }) => {
        setFullName(data?.full_name || data?.full_name_ar || "");
      });
  }, [user.id]);

  const headerBoxRef = useRef<HTMLDivElement>(null);
  const [headerH, setHeaderH] = useState(64);
  useEffect(() => {
    const el = headerBoxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setHeaderH(el.getBoundingClientRect().height));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  const userMenuDropdown = mounted && userOpen && createPortal(
    <>
      <div className="fixed inset-0 z-40" onClick={() => setUserOpen(false)} />
      <div
        className="fixed w-56 bg-white rounded-xl shadow-lg py-1 text-gray-700 text-sm z-50 border border-brand-100"
        style={{ top: userMenuPos.top, left: userMenuPos.left }}
        dir="rtl"
      >
        <div className="px-4 py-2 border-b">
          <p className="text-[13px] font-semibold text-brand-900 truncate">
            {operator ? operator.name : (fullName || "—")}
          </p>
          <p className="text-[11px] text-gray-400 truncate" dir="ltr">
            {operator ? `${roleAr}${fullName ? ` · ${fullName}` : ""}` : user.email}
          </p>
        </div>
        {(operator || opImpersonating) && (
          <>
            <button
              onClick={() => { setUserOpen(false); switchOperator(); }}
              className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-gray-700 flex items-center gap-2"
            >
              <RefreshCw size={14} aria-hidden="true" />
              {opImpersonating ? "معاينة كفرد" : "تبديل الفرد"}
            </button>
            {operator && !opImpersonating && (
              <button
                onClick={() => { setUserOpen(false); changePin(); }}
                className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-gray-700 flex items-center gap-2"
              >
                <KeyRound size={14} aria-hidden="true" />
                رقمي السري
              </button>
            )}
            <div className="border-t border-brand-100 my-1" />
          </>
        )}
        <button
          onClick={() => { setUserOpen(false); setShowSettings(true); }}
          className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-gray-700 flex items-center gap-2"
        >
          <Settings size={14} aria-hidden="true" />
          الإعدادات
        </button>
        <button
          onClick={signOut}
          className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-red-600 flex items-center gap-2"
        >
          <LogOut size={14} aria-hidden="true" />
          تسجيل الخروج
        </button>
      </div>
    </>,
    document.body,
  );

  const compactUserBtn = (
    <div className="relative shrink-0">
      <button
        ref={avatarBtnRef}
        onClick={toggleUserMenu}
        aria-label="قائمة المستخدم"
        className="w-[18px] h-[18px] rounded-full bg-brand-lime text-brand-900 flex items-center justify-center text-[8px] font-bold hover:opacity-90 active:scale-95 transition shrink-0"
      >
        {initialsOf(operator ? operator.name : (fullName || user.email || "U"))}
      </button>
      {userMenuDropdown}
    </div>
  );

  return (
    <>
      <header
        dir="rtl"
        className="fixed inset-x-0 z-40 transition-transform duration-200"
        style={{ top: impH, transform: hidden ? "translateY(-130%)" : "translateY(0)" }}
      >
        <div
          ref={headerBoxRef}
          className="relative overflow-hidden flex items-center justify-between gap-2 px-4"
          style={{
            paddingTop: "calc(env(safe-area-inset-top) + 7px)",
            paddingBottom: 8,
            background: "rgba(15,20,36,0.55)",
            backdropFilter: "blur(16px) saturate(160%)",
            WebkitBackdropFilter: "blur(16px) saturate(160%)",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <span
            aria-hidden="true"
            className="absolute rounded-full pointer-events-none transition-[background] duration-700"
            style={{
              width: 110, height: 110, right: -30, top: -45,
              background: isNight
                ? "radial-gradient(circle, rgba(123,134,201,0.45), transparent 70%)"
                : "radial-gradient(circle, rgba(255,199,92,0.5), transparent 70%)",
            }}
          />
          {isNight && (
            <span aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
              <style>{`
                @keyframes appHeaderTwinkle { 0%,100% { opacity: .25; } 50% { opacity: 1; } }
              `}</style>
              {STAR_POSITIONS.map((s, i) => (
                <span
                  key={i}
                  className="absolute rounded-full bg-white"
                  style={{
                    width: s.size, height: s.size, right: s.right, top: s.top,
                    animation: `appHeaderTwinkle ${s.dur}s ease-in-out infinite`,
                    animationDelay: `${s.delay}s`,
                  }}
                />
              ))}
            </span>
          )}

          <Link href={dashboard} className="relative shrink-0 hover:opacity-90 transition-opacity" aria-label="الرئيسية">
            <img src="/eltizam-logo-white.svg" alt="التزام" className="h-7 w-auto object-contain block" />
          </Link>

          <div className="relative flex items-center gap-2 min-w-0" dir="rtl">
            <div className="relative flex flex-col items-start gap-0.5 min-w-0" dir="ltr">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="text-[13px] font-semibold text-white whitespace-nowrap">Eltizam Egypt</span>
                <BrandDiamonds size={5} />
              </div>
              <div className="flex items-center gap-1.5 h-4">
                <span className="text-[9px] text-white/50 tracking-wide whitespace-nowrap leading-none">SECURITY MANAGEMENT</span>
                {OrgBtn}
                <span className="[&_button]:!w-[18px] [&_button]:!h-[18px] [&_svg]:!w-[13px] [&_svg]:!h-[13px]">
                  <NotificationBell role={role} dark />
                </span>
                {compactUserBtn}
              </div>
            </div>
            {noBottomNav && (
              <button
                onClick={() => setAllScreensOpen(true)}
                aria-label="جميع الشاشات"
                className="w-4 h-[18px] flex items-center justify-center text-white/70 hover:text-white transition-colors shrink-0"
              >
                <Menu size={16} />
              </button>
            )}
          </div>
        </div>
      </header>
      <div style={{ height: headerH }} aria-hidden />
      {orgOverlay}

      {!onDashboard && !noBottomNav && (
        <div
          dir="rtl"
          className="fixed bottom-0 inset-x-0 z-40 h-[34px] bg-brand-900 border-t border-white/10 flex items-center px-3"
        >
          <Link
            href={backHref}
            className="flex items-center gap-1.5 text-white text-[12px] font-bold px-3 py-1 rounded-full hover:bg-white/10 active:scale-95 transition-transform"
            aria-label="الرئيسية"
          >
            <ChevronRight size={15} aria-hidden="true" />
            الرئيسية
          </Link>
        </div>
      )}

      {noBottomNav && (
        <AllScreensSheet items={fullNavItems} open={allScreensOpen} onClose={() => setAllScreensOpen(false)} />
      )}

      {showSettings && <UserSettingsModal role={role} onClose={() => setShowSettings(false)} />}
    </>
  );
}
