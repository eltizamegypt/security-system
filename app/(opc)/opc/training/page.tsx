"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { useActiveOperator,useActiveOperatorControls } from "@/components/opc/ActiveOperatorProvider";
import TrainingScreen from "@/components/training/TrainingScreen";

type Site = { id: string; name: string };

export default function OpcTrainingPage() {
  const supabase = createClient();
  const { operator } = useActiveOperator();
  const { selectSite } = useActiveOperatorControls();
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);
  const [loadingSites, setLoadingSites] = useState(true);

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }

    const { data: assignRows } = await supabase
      .from("user_site_assignments")
      .select("site_id")
      .eq("user_id", meRow.id)
      .eq("status", "active");

    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    if (ids.length === 0) { setSites([]); setLoadingSites(false); return; }

    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length === 1) setSelectedSite(list[0]);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadSites(); }, [loadSites]);
  useEffect(() => { if (selectedSite) selectSite(selectedSite.id); }, [selectedSite, selectSite]);

  if (loadingSites) return <div dir="rtl" className="px-4 pt-6"><p className="text-sm text-gray-400">جارٍ التحميل...</p></div>;
  if (sites.length === 0) return <div dir="rtl" className="px-4 pt-10 text-center"><p className="text-sm text-gray-500">مفيش مواقع معيّنة لك حالياً</p></div>;

  return (
    <div dir="rtl">
      {sites.length > 1 && (
        <div className="flex gap-2 px-4 pt-4 overflow-x-auto">
          {sites.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSite(s)}
              className={`text-xs whitespace-nowrap px-3 py-1.5 rounded-lg font-medium ${selectedSite?.id === s.id ? "bg-blue-50 text-blue-600" : "border border-gray-200 text-gray-500"}`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {selectedSite && <TrainingScreen siteId={selectedSite.id} siteName={selectedSite.name} operatorId={operator?.id ?? null} />}
    </div>
  );
}
