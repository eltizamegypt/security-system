"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Sun,Moon,ChevronLeft } from "lucide-react";
import { fetchSiteBoth,type SiteBoth,type RoleNode } from "@/lib/utils/orgStructure";
import OrgStructurePopup from "@/components/dashboard/OrgStructurePopup";

type Site = { id: string; name: string };

function total(nodes: RoleNode[]) { return nodes.reduce((s, n) => s + n.count, 0); }

export default function TopManagementStructurePage() {
  const supabase = createClient();
  const [sites, setSites] = useState<Site[]>([]);
  const [data, setData] = useState<Record<string, SiteBoth>>({});
  const [loading, setLoading] = useState(true);
  const [openSite, setOpenSite] = useState<Site | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").eq("status", "active");
    const siteList = ((siteRows ?? []) as { id: string; name_ar: string }[]).map((s) => ({ id: s.id, name: s.name_ar }));
    setSites(siteList);
    const results = await Promise.all(siteList.map(async (s) => ({ siteId: s.id, both: await fetchSiteBoth(supabase, s.id) })));
    const map: Record<string, SiteBoth> = {};
    results.forEach((r) => { map[r.siteId] = r.both; });
    setData(map);
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div dir="rtl" className="px-4 pt-5 pb-24">
      <h1 className="text-lg font-bold text-gray-900 mb-4">الهيكل التنظيمي</h1>

      {loading ? (
        <p className="text-sm text-gray-400 text-center py-10">جارٍ التحميل...</p>
      ) : (
        <div className="bg-white rounded-2xl border border-brand-100 overflow-hidden divide-y divide-brand-50">
          {sites.map((s) => {
            const both = data[s.id];
            const hasAny = both && (both.day.length > 0 || both.night.length > 0);
            return (
              <button
                key={s.id}
                onClick={() => hasAny && setOpenSite(s)}
                disabled={!hasAny}
                className="w-full flex items-center justify-between px-4 py-3.5 text-right disabled:opacity-40"
              >
                <span className="text-[13px] font-bold text-brand-900">{s.name}</span>
                <span className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-[11px] font-bold text-amber-600">
                    <Sun size={13} /> {both?.day.length ? total(both.day) : "—"}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-bold text-indigo-600">
                    <Moon size={13} /> {both?.night.length ? total(both.night) : "—"}
                  </span>
                  <ChevronLeft size={15} className="text-gray-300" />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {openSite && (
        <OrgStructurePopup siteName={openSite.name} siteId={openSite.id} data={data[openSite.id] ?? null} onClose={() => setOpenSite(null)} />
      )}
    </div>
  );
}
