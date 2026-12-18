"use client";

import { useState,useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Mail,Lock,Eye,EyeOff } from "lucide-react";
import { BrandDiamonds } from "@/components/nav/BrandDiamonds";
import { roleOf } from "@/lib/auth/role";

const VALID_ROLES = new Set(["operating_company", "opc", "site_manager", "top_management", "developer"]);
const REMEMBER_KEY = "eltizam_remembered_email";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem(REMEMBER_KEY) : null;
    if (saved) setEmail(saved);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const role = roleOf(session.user);
      if (!role || !VALID_ROLES.has(role)) {
        supabase.auth.signOut().then(() => router.refresh());
      }
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError) {
      setError("البريد الإلكتروني أو كلمة المرور غير صحيحة");
      setLoading(false);
      return;
    }

    if (remember) {
      localStorage.setItem(REMEMBER_KEY, email);
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }

    const role = roleOf(data.user);

    switch (role) {
      case "operating_company":
      case "opc":
        window.location.href = "/opc/dashboard";
        break;
      case "site_manager":
        window.location.href = "/site-manager/dashboard";
        break;
      case "top_management":
        window.location.href = "/top-management/dashboard";
        break;
      case "developer":
        window.location.href = "/developer/dashboard";
        break;
      default:
        setError("لا يوجد دور محدد لهذا المستخدم. تواصل مع المسؤول.");
        await supabase.auth.signOut();
        setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 overflow-hidden bg-brand-surface" dir="rtl">
      <div
        className="absolute inset-x-0 top-0 h-[44vh] sm:h-[46vh] md:h-[48vh]"
        style={{
          background: "linear-gradient(120deg, #13182B 0%, #0d1220 100%)",
          clipPath: "polygon(0 0, 100% 0, 100% 58%, 0 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 h-full overflow-y-auto flex flex-col items-center px-6 pb-10">
        <div className="flex flex-col items-center pt-10 sm:pt-12 md:pt-14 shrink-0">
          <img
            src="/eltizam-logo-white.svg"
            alt="Eltizam"
            className="h-11 sm:h-12 md:h-14 lg:h-16 w-auto object-contain"
          />
          <p className="text-[11px] text-white/50 mt-2 tracking-wide" dir="ltr">
            Eltizam Egypt - Security Management
          </p>
        </div>

        <div className="flex items-center gap-2 mt-7 sm:mt-8 md:mt-9 shrink-0">
          <BrandDiamonds size={9} />
          <h2 className="text-white text-[15px] sm:text-base font-bold">تسجيل الدخول</h2>
        </div>

        <form onSubmit={handleSubmit} className="w-full max-w-sm mt-8 space-y-4 shrink-0">
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-white mb-1.5"
              style={{ textShadow: "0 1px 3px rgba(0,0,0,0.55)" }}
            >
              البريد الإلكتروني
            </label>
            <div className="flex items-center gap-2 bg-white/90 backdrop-blur-sm rounded-xl px-3 py-2.5 shadow-sm">
              <Mail size={16} className="text-brand-300 shrink-0" aria-hidden="true" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@company.com"
                className="w-full bg-transparent text-sm text-brand-900 focus:outline-none placeholder:text-brand-300"
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-xs font-medium text-brand-500 mb-1.5">
              كلمة المرور
            </label>
            <div className="flex items-center gap-2 bg-white/90 backdrop-blur-sm rounded-xl px-3 py-2.5 shadow-sm">
              <Lock size={16} className="text-brand-300 shrink-0" aria-hidden="true" />
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-transparent text-sm text-brand-900 focus:outline-none placeholder:text-brand-300"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="text-brand-200 hover:text-brand-500 shrink-0"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 rounded border-brand-200 text-brand-700 focus:ring-brand-500"
            />
            <span className="text-xs text-brand-500">تذكرني</span>
          </label>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 text-center">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="relative w-full bg-brand-900 hover:bg-brand-700 disabled:opacity-90 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl transition-colors text-sm mt-1 overflow-hidden"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="flex items-center gap-1" aria-hidden="true">
                  <span className="w-2 h-2 rotate-45 rounded-[2px] bg-brand-lime animate-pulse" />
                  <span
                    className="w-2 h-2 rotate-45 rounded-[2px] bg-brand-sky animate-pulse"
                    style={{ animationDelay: "0.15s" }}
                  />
                  <span
                    className="w-2 h-2 rotate-45 rounded-[2px] bg-white animate-pulse"
                    style={{ animationDelay: "0.3s" }}
                  />
                </span>
                جارٍ تسجيل الدخول...
              </span>
            ) : (
              "دخول"
            )}
          </button>
        </form>

        <p className="text-center text-[10px] mt-6 text-brand-900/40 shrink-0" dir="ltr">
          Developed &amp; Architect by Major Ahmed Hadhoud
        </p>
      </div>
    </div>
  );
}
