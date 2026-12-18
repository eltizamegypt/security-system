"use client";

import { useState,useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Search,Users,Building,MapPin,UserCog,Book,ChevronLeft,ShieldCheck,FileText,Tag } from "lucide-react";

type Counts = { clients: number; opcs: number; sites: number; activeSites: number; team: number };

const AREAS = [
  { key: "clients", href: "/developer/foundation/clients", label: "العملاء", icon: Users, tone: "accent" as const },
  { key: "opcs", href: "/developer/foundation/operating-companies", label: "شركات التشغيل", icon: Building, tone: "accent" as const },
  { key: "sites", href: "/developer/foundation/sites", label: "المواقع", icon: MapPin, tone: "success" as const },
  { key: "contracts", href: "/developer/foundation/contracts", label: "العقود المنطقية", icon: FileText, tone: "accent" as const },
  { key: "team", href: "/developer/foundation/team", label: "الفريق", icon: UserCog, tone: "accent" as const },
  { key: "access", href: "/developer/foundation/access", label: "مركز الصلاحيات (الأشخاص · الحزم · السجل)", icon: ShieldCheck, tone: "accent" as const },
  { key: "permissions", href: "/developer/foundation/permissions", label: "الصلاحيات — الشاشة القديمة (لكل مستخدم/موقع)", icon: ShieldCheck, tone: "accent" as const },
  { key: "reference", href: "/developer/foundation/reference-library", label: "المرجعيات", icon: Book, tone: "warning" as const },
  { key: "logos", href: "/developer/foundation/logos", label: "مكتبة الشعارات (عملاء · مواقع · براندات)", icon: Tag, tone: "accent" as const },
];

const TONE_CLASSES: Record<string, string> = {
  accent: "bg-brand-sky-soft text-brand-sky-dark",
  success: "bg-brand-lime-soft text-brand-lime-dark",
  warning: "bg-amber-100 text-amber-700",
};

type SearchItem = { type: string; label: string; sub: string; href: string };

export default function FoundationHome() {
  const supabase = createClient();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchItem[]>([]);

  useEffect(() => {
    async function load() {
      const [clientsRes, opcsRes, sitesRes, teamRes] = await Promise.all([
        supabase.from("clients").select("id, name_ar").eq("status", "active"),
        supabase.from("operating_companies").select("id").eq("status", "active"),
        supabase.from("sites").select("id, name_ar, code").eq("status", "active"),
        supabase.from("users").select("id, full_name_ar, full_name, job_title").eq("status", "active")
          .in("access_role", ["site_manager", "operating_company", "top_management"]),
      ]);
      const contractsRes = await supabase.from("contracts").select("site_id").eq("status", "active");
      const activeSiteIds = new Set(((contractsRes.data ?? []) as { site_id: string }[]).map((c) => c.site_id));

      const clients = (clientsRes.data ?? []) as { id: string; name_ar: string }[];
      const sites = (sitesRes.data ?? []) as { id: string; name_ar: string; code: string }[];
      const team = (teamRes.data ?? []) as { id: string; full_name_ar: string; full_name: string; job_title: string | null }[];

      setCounts({
        clients: clients.length,
        opcs: (opcsRes.data ?? []).length,
        sites: sites.length,
        activeSites: sites.filter((s) => activeSiteIds.has(s.id)).length,
        team: team.length,
      });

      setItems([
        ...clients.map((c): SearchItem => ({ type: "عميل", label: c.name_ar, sub: "", href: "/developer/foundation/clients" })),
        ...sites.map((s): SearchItem => ({ type: "موقع", label: s.name_ar, sub: s.code, href: "/developer/foundation/sites" })),
        ...team.map((u): SearchItem => ({ type: "فريق", label: u.full_name_ar || u.full_name, sub: u.job_title ?? "", href: "/developer/foundation/team" })),
      ]);
    }
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const results = query.trim().length >= 2
    ? items.filter((i) => i.label.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
    : [];

  function subLabel(area: (typeof AREAS)[number]): string | null {
    if (!counts) return null;
    if (area.key === "clients") return String(counts.clients);
    if (area.key === "opcs") return String(counts.opcs);
    if (area.key === "sites") return `${counts.sites} موقع · ${counts.activeSites} بعقد نشط`;
    if (area.key === "team") return String(counts.team);
    return null;
  }

  return (
    <div>
      <h1 className="text-lg font-bold text-brand-900 mb-1">شاشات التأسيس</h1>
      <p className="text-[12px] text-gray-500 mb-4">العملاء، المواقع، الفريق، المرجعيات</p>

      <div className="relative mb-4">
        <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="دور على عميل، موقع، أو عضو فريق..."
          className="w-full border border-brand-100 rounded-xl pr-9 pl-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300"
        />
      </div>

      {results.length > 0 ? (
        <div className="space-y-1.5">
          {results.map((r, i) => (
            <Link key={i} href={r.href} className="flex items-center justify-between bg-white rounded-xl border border-brand-100 px-3.5 py-2.5 hover:border-brand-300">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-brand-900 truncate">{r.label}</p>
                {r.sub && <p className="text-[11px] text-gray-400 truncate">{r.sub}</p>}
              </div>
              <span className="text-[10px] text-brand-500 bg-brand-surface px-2 py-0.5 rounded-full shrink-0">{r.type}</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {AREAS.map((area) => {
            const Icon = area.icon;
            return (
              <Link
                key={area.key}
                href={area.href}
                className="flex items-center gap-3 bg-white rounded-xl px-3.5 py-3 shadow-sm hover:shadow transition-shadow"
              >
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TONE_CLASSES[area.tone]}`}>
                  <Icon size={17} />
                </span>
                <span className="flex-1 text-[14px] font-medium text-gray-800">{area.label}</span>
                {subLabel(area) && <span className="text-[12px] text-gray-500">{subLabel(area)}</span>}
                <ChevronLeft size={15} className="text-gray-300 shrink-0" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
