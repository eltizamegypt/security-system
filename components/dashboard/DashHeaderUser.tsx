"use client";

import { useEffect,useRef,useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { Settings,LogOut } from "lucide-react";
import NotificationBell from "@/components/nav/NotificationBell";
import UserSettingsModal from "@/components/nav/UserSettingsModal";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
}

export default function DashHeaderUser() {
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [mounted, setMounted] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      supabase.from("users").select("full_name, full_name_ar").eq("auth_user_id", user.id).maybeSingle()
        .then(({ data }) => setName(data?.full_name || data?.full_name_ar || user.email || ""));
    });
  }, []);

  function toggle() {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setPos({ top: r.bottom + 8, left: Math.max(12, Math.min(r.left, window.innerWidth - 224 - 12)) });
    }
    setOpen((o) => !o);
  }

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="flex items-center gap-1">
      <span className="[&_button]:!w-[18px] [&_button]:!h-[18px] [&_svg]:!w-[13px] [&_svg]:!h-[13px]">
        <NotificationBell role="top_management" dark />
      </span>
      <button
        ref={btnRef}
        onClick={toggle}
        aria-label="قائمة المستخدم"
        className="w-[18px] h-[18px] rounded-full bg-brand-lime text-brand-900 flex items-center justify-center text-[8px] font-bold hover:opacity-90 active:scale-95 transition shrink-0"
      >
        {initialsOf(name || "U")}
      </button>

      {mounted && open && createPortal(
        <>
          <div className="fixed inset-0 z-[190]" onClick={() => setOpen(false)} />
          <div
            dir="rtl"
            className="fixed w-56 bg-white rounded-xl shadow-lg py-1 text-gray-700 text-sm z-[191] border border-brand-100"
            style={{ top: pos.top, left: pos.left }}
          >
            <div className="px-4 py-2 border-b">
              <p className="text-[13px] font-semibold text-brand-900 truncate">{name || "—"}</p>
              <p className="text-[11px] text-gray-400 truncate">الإدارة العليا</p>
            </div>
            <button
              onClick={() => { setOpen(false); setShowSettings(true); }}
              className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-gray-700 flex items-center gap-2"
            >
              <Settings size={14} aria-hidden="true" /> الإعدادات
            </button>
            <button
              onClick={signOut}
              className="w-full text-right px-4 py-2.5 hover:bg-gray-50 text-red-600 flex items-center gap-2"
            >
              <LogOut size={14} aria-hidden="true" /> تسجيل الخروج
            </button>
          </div>
        </>,
        document.body,
      )}

      {showSettings && <UserSettingsModal role="top_management" onClose={() => setShowSettings(false)} />}
    </div>
  );
}
