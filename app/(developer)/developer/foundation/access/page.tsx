"use client";

import { useCallback,useEffect,useMemo,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Search,Loader2,ChevronLeft } from "lucide-react";
import { CAPABILITY_CATALOG } from "@/lib/utils/capabilities";
import { describeAudit,loadAccessData,loadAudit,type AccessData,type AuditRow,type Person } from "@/lib/utils/accessCenter";
import PersonSheet from "@/components/foundation/access/PersonSheet";
import PackagesTab from "@/components/foundation/access/PackagesTab";

type Tab = "people" | "packages" | "audit";
type Filter = "all" | "operator" | "operating_company" | "site_manager" | "top_management" | "developer";

const FILTERS: { v: Filter; l: string }[] = [
  { v: "all", l: "الكل" },
  { v: "operator", l: "أفراد التشغيل" },
  { v: "operating_company", l: "حسابات التشغيل" },
  { v: "site_manager", l: "مديرو المواقع" },
  { v: "top_management", l: "الإدارة العليا" },
  { v: "developer", l: "المطوّر" },
];

const CAP_LABEL = new Map(CAPABILITY_CATALOG.flatMap((g) => g.caps.map((c) => [c.key, c.label] as const)));

export default function AccessCenterPage() {
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<Tab>("people");
  const [data, setData] = useState<AccessData | null>(null);
  const [audit, setAudit] = useState<AuditRow[] | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [openKey, setOpenKey] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setData(await loadAccessData(supabase));
  }, [supabase]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { if (tab === "audit") loadAudit(supabase).then(setAudit); }, [tab, supabase]);

  const pkgName = useMemo(() => new Map((data?.packages ?? []).map((p) => [p.id, p.name])), [data]);
  const people = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.people ?? [])
      .filter((p) => (filter === "all" ? true : p.group === filter))
      .filter((p) => !term || `${p.name} ${p.siteName ?? ""} ${p.subtitle}`.toLowerCase().includes(term))
      .sort((a, b) => Number(!a.active) - Number(!b.active) || (a.siteName ?? "").localeCompare(b.siteName ?? "", "ar") || a.name.localeCompare(b.name, "ar"));
  }, [data, q, filter]);
  const open = data?.people.find((p) => `${p.type}:${p.id}` === openKey) ?? null;

  function badge(p: Person) {
    if (p.packageId) return { text: pkgName.get(p.packageId) ?? "حزمة", cls: "bg-brand-900 text-white" };
    return p.type === "operator"
      ? { text: "غير مقيّد", cls: "bg-amber-50 text-amber-700" }
      : { text: "إعداد قديم", cls: "bg-gray-100 text-gray-500" };
  }

  return (
    <div dir="rtl" className="max-w-2xl mx-auto">
      <h1 className="text-lg font-bold text-brand-900">مركز الصلاحيات</h1>
      <p className="text-[12px] text-gray-500 mb-4">حدّد لكل شخص ما يظهر له وما يستطيع تنفيذه، عبر حزم جاهزة قابلة للتعديل.</p>

      <div className="grid grid-cols-3 gap-1 bg-gray-100 rounded-2xl p-1 mb-4">
        {([["people", "الأشخاص"], ["packages", "الحزم"], ["audit", "السجل"]] as [Tab, string][]).map(([v, l]) => (
          <button key={v} onClick={() => setTab(v)} className={`py-2 rounded-xl text-[13px] font-bold transition-colors ${tab === v ? "bg-white text-brand-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
        ))}
      </div>

      {!data ? (
        <div className="flex justify-center py-12"><Loader2 className="animate-spin text-gray-400" /></div>
      ) : tab === "people" ? (
        <>
          <div className="relative mb-2">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الموقع"
              className="w-full border border-gray-200 rounded-xl pr-9 pl-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300" />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-2 mb-2 -mx-1 px-1">
            {FILTERS.map((f) => (
              <button key={f.v} onClick={() => setFilter(f.v)} className={`shrink-0 text-[12px] font-bold px-3 py-1.5 rounded-full border ${filter === f.v ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-500 border-gray-200"}`}>{f.l}</button>
            ))}
          </div>
          <div className="space-y-2">
            {people.length === 0 && <p className="text-center text-sm text-gray-400 py-8">لا يوجد نتائج</p>}
            {people.map((p) => {
              const b = badge(p);
              return (
                <button key={`${p.type}:${p.id}`} onClick={() => setOpenKey(`${p.type}:${p.id}`)}
                  className={`w-full text-right bg-white border border-gray-100 rounded-2xl px-4 py-3 flex items-center gap-3 hover:border-brand-900 transition-colors ${p.active ? "" : "opacity-50"}`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-brand-900 truncate">{p.name}</p>
                    <p className="text-[11px] text-gray-500 truncate">{p.subtitle}{p.siteName ? ` · ${p.siteName}` : ""}</p>
                  </div>
                  <span className={`text-[10.5px] font-bold rounded-full px-2.5 py-1 shrink-0 ${b.cls}`}>{b.text}</span>
                  <ChevronLeft size={15} className="text-gray-300 shrink-0" />
                </button>
              );
            })}
          </div>
        </>
      ) : tab === "packages" ? (
        <PackagesTab supabase={supabase} packages={data.packages} onChanged={reload} />
      ) : !audit ? (
        <div className="flex justify-center py-12"><Loader2 className="animate-spin text-gray-400" /></div>
      ) : (
        <div className="space-y-2">
          {audit.length === 0 && <p className="text-center text-sm text-gray-400 py-8">لا توجد تغييرات مسجّلة بعد</p>}
          {audit.map((r) => (
            <div key={r.id} className="bg-white border border-gray-100 rounded-xl px-3 py-2.5">
              <p className="text-[13px] text-gray-800 leading-snug">{describeAudit(r, (k) => CAP_LABEL.get(k) ?? k)}</p>
              <p className="text-[10.5px] text-gray-400 mt-0.5">{r.actor} · {new Date(r.at).toLocaleString("ar-EG")}</p>
            </div>
          ))}
        </div>
      )}

      {open && data && <PersonSheet key={openKey} supabase={supabase} person={open} packages={data.packages} onClose={() => setOpenKey(null)} onChanged={reload} />}
    </div>
  );
}
