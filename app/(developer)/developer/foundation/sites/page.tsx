"use client";

import { useState,useEffect,useMemo } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Building2,MapPin,Plus,ChevronLeft } from "lucide-react";
import { fetchReadinessForSites,stepDone,type SiteReadiness } from "@/lib/utils/siteReadiness";
import { STEP_DEFS } from "@/components/foundation/site-wizard/StepReview";
import { logoClass,resolveSiteLogo } from "@/lib/utils/logos";
import { ProgressRing } from "@/components/foundation/site-wizard/WizardBits";

type Site = {
  id: string; code: string; name_ar: string; city: string | null; status: string;
  client_id: string | null; operating_company_id: string | null; logo_url: string | null;
  logo_dark_bg: boolean | null; logo_from_client: boolean | null;
  clients: { logo_url: string | null; logo_dark_bg: boolean | null } | { logo_url: string | null; logo_dark_bg: boolean | null }[] | null;
};

export default function SitesPage() {
  const supabase = useMemo(() => createClient(), []);
  const [sites, setSites] = useState<Site[]>([]);
  const [clients, setClients] = useState<Record<string, string>>({});
  const [opcs, setOpcs] = useState<Record<string, string>>({});
  const [ready, setReady] = useState<Record<string, SiteReadiness>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [s, c, o] = await Promise.all([
        supabase.from("sites").select("id, code, name_ar, city, status, client_id, operating_company_id, logo_url, logo_dark_bg, logo_from_client, clients(logo_url, logo_dark_bg)").order("created_at", { ascending: false }),
        supabase.from("clients").select("id, name_ar"),
        supabase.from("operating_companies").select("id, name_ar"),
      ]);
      const list = (s.data ?? []) as Site[];
      setSites(list);
      setClients(Object.fromEntries(((c.data ?? []) as { id: string; name_ar: string }[]).map((x) => [x.id, x.name_ar])));
      setOpcs(Object.fromEntries(((o.data ?? []) as { id: string; name_ar: string }[]).map((x) => [x.id, x.name_ar])));
      setLoading(false);
      setReady(await fetchReadinessForSites(supabase, list.map((x) => x.id)));
    })();
  }, [supabase]);

  const required = STEP_DEFS.filter((s) => s.required);
  const active = sites.filter((s) => s.status === "active");
  const archived = sites.filter((s) => s.status !== "active");

  function Card({ site }: { site: Site }) {
    const r = ready[site.id];
    const done = r ? required.filter((s) => stepDone(s.key, r)).length : 0;
    const missing = r ? required.filter((s) => !stepDone(s.key, r)).map((s) => s.short) : [];
    return (
      <Link
        href={`/developer/foundation/sites/${site.id}`}
        className="flex items-center gap-3 bg-white rounded-2xl shadow-sm px-4 py-3.5 active:scale-[0.98] transition-transform"
      >
        <div className="w-12 h-12 rounded-xl bg-brand-900 flex items-center justify-center overflow-hidden shrink-0">
          {(() => {
            const ref = resolveSiteLogo(site, Array.isArray(site.clients) ? site.clients[0] : site.clients);
            return ref
              ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={ref.url} alt="" className={`w-full h-full object-contain p-1.5 ${logoClass(ref.white, "dark")}`} />
              : <Building2 size={20} className="text-white/30" />;
          })()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-black text-brand-900 truncate">{site.name_ar}</p>
          <p className="text-xs text-gray-500 truncate mt-0.5">
            {clients[site.client_id ?? ""] ?? "—"}
            {site.operating_company_id && ` · ${opcs[site.operating_company_id] ?? ""}`}
            {site.city && <span className="inline-flex items-center gap-0.5 mr-2"><MapPin size={10} />{site.city}</span>}
          </p>
          {r && (
            <p className={`text-[11px] mt-1 font-bold ${missing.length === 0 ? "text-emerald-600" : "text-amber-600"}`}>
              {missing.length === 0 ? "جاهز للتشغيل" : `ناقص: ${missing.join("، ")}`}
            </p>
          )}
        </div>
        <div className="shrink-0 rounded-full bg-brand-900">
          <ProgressRing done={done} total={required.length} size={46} />
        </div>
        <ChevronLeft size={18} className="text-gray-300 shrink-0 -mr-1" />
      </Link>
    );
  }

  return (
    <div className="max-w-xl mx-auto">
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="text-lg font-black text-brand-900">المواقع</h1>
          <p className="text-xs text-gray-500 mt-0.5">{active.length} موقع نشط</p>
        </div>
        <Link href="/developer/foundation/sites/new" className="bg-brand-lime text-brand-900 text-sm px-4 py-2.5 rounded-2xl font-black flex items-center gap-1.5 active:scale-95">
          <Plus size={16} strokeWidth={3} /> موقع جديد
        </Link>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400 text-sm">جاري التحميل...</div>
      ) : sites.length === 0 ? (
        <div className="text-center py-16">
          <MapPin size={40} className="mx-auto mb-3 text-brand-200" />
          <p className="text-gray-500 font-medium">لا توجد مواقع بعد</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">{active.map((s) => <Card key={s.id} site={s} />)}</div>
          {archived.length > 0 && (
            <div className="mt-6">
              <p className="text-xs text-gray-400 font-medium mb-2">مؤرشف ({archived.length})</p>
              <div className="space-y-2 opacity-60">{archived.map((s) => <Card key={s.id} site={s} />)}</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
