"use client";

import { useScreenAccess } from "@/lib/access/useScreenAccess";
import { useState,useEffect,useCallback } from "react";
import { X,ChevronLeft,ArrowRight,User,ClipboardList,ListChecks,Target } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import SiteReportDefaultsEditor from "@/components/daily-events/SiteReportDefaultsEditor";
import IncidentDefaultsEditor from "@/components/incidents/IncidentDefaultsEditor";
import DeploymentPointsEditor from "@/components/foundation/sheets/DeploymentPointsEditor";
import TmProfileEditor from "@/components/nav/TmProfileEditor";
import ReportSheetsManager from "@/components/foundation/ReportSheetsManager";
import type { AppRole } from "./AppHeader";

type Site = { id: string; name: string };
type Key = "tm_profile" | "report_sheets" | "report_defaults" | "deployment_points";

type Item = {
  key: Key;
  label: string;
  hint: string;
  icon: LucideIcon;
  section: "account" | "daily_report" | "site";
  tmOnly?: boolean;
  siteScoped?: boolean;
};

const ITEMS: Item[] = [
  { key: "tm_profile", label: "الملف الشخصي", hint: "اسمك ونبذتك في صفحة الترحيب", icon: User, section: "account", tmOnly: true },
  { key: "report_sheets", label: "الشيتات", hint: "إضافة وتعديل وحذف شيتات وأعمدة الأحداث", icon: ClipboardList, section: "daily_report", siteScoped: true },
  { key: "report_defaults", label: "القيم الافتراضية", hint: "قيم التقرير اليومي لكل شيت، ومستلم بلاغ ومدير مشروع الحوادث", icon: ListChecks, section: "daily_report", siteScoped: true },
  { key: "deployment_points", label: "نقاط الانتشار", hint: "إضافة وتعديل نقاط الانتشار الأمنية للموقع", icon: Target, section: "site", siteScoped: true },
];

const SECTION_LABEL: Record<Item["section"], string> = {
  account: "حسابي",
  daily_report: "التقرير اليومي",
  site: "الموقع",
};

export default function UserSettingsModal({ onClose, role }: { onClose: () => void; role?: AppRole }) {
  const supabase = createClient();
  const { can } = useScreenAccess();
  const GATED: Partial<Record<Key, string>> = { report_sheets: "settings.report_sheets", report_defaults: "settings.report_defaults", deployment_points: "settings.deployment_points" };
  const items = ITEMS.filter((i) => (!i.tmOnly || role === "top_management") && (!GATED[i.key] || can(GATED[i.key]!)));

  const [active, setActive] = useState<Key | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [loadingSites, setLoadingSites] = useState(true);
  const [defaultsSub, setDefaultsSub] = useState<"daily" | "incident">("daily");

  const loadSites = useCallback(async () => {
    setLoadingSites(true);
    const { data: { user } } = await supabase.auth.getUser();
    const { data: meRow } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    if (!meRow) { setSites([]); setLoadingSites(false); return; }
    const { data: assignRows } = await supabase
      .from("user_site_assignments").select("site_id").eq("user_id", meRow.id).eq("status", "active");
    const ids = (assignRows ?? []).map((r) => r.site_id as string);
    const { data: siteRows } = await supabase.from("sites").select("id, name_ar").in("id", ids.length ? ids : ["__none__"]).eq("status", "active");
    const list = (siteRows ?? []).map((s: { id: string; name_ar: string }) => ({ id: s.id, name: s.name_ar }));
    setSites(list);
    if (list.length >= 1) setSelectedSiteId((prev) => prev || list[0].id);
    setLoadingSites(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadSites(); }, [loadSites]);

  const current = items.find((i) => i.key === active) ?? null;
  const sections: Item["section"][] = ["account", "daily_report", "site"];

  function subToggle(opts: { v: string; label: string }[], val: string, set: (v: string) => void) {
    return (
      <div className="flex gap-1.5 mb-4 bg-gray-100 rounded-xl p-1">
        {opts.map((o) => (
          <button
            key={o.v}
            onClick={() => set(o.v)}
            className={`flex-1 text-[12px] font-bold py-1.5 rounded-lg transition-colors ${val === o.v ? "bg-white text-brand-900 shadow-sm" : "text-gray-500"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  function content() {
    if (!current) return null;
    if (current.key === "tm_profile") return <TmProfileEditor />;

    if (loadingSites) return <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>;
    if (sites.length === 0) {
      return current.key === "report_sheets"
        ? <ReportSheetsManager />
        : <p className="text-sm text-gray-400 text-center py-6">مفيش مواقع معيّنة لك حالياً</p>;
    }

    const sitePicker = sites.length > 1 && (
      <div className="mb-4">
        <label className="block text-[11px] text-gray-500 mb-1.5">الموقع</label>
        <select value={selectedSiteId} onChange={(e) => setSelectedSiteId(e.target.value)} className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white">
          {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    );
    if (!selectedSiteId) return sitePicker;

    if (current.key === "report_sheets") {
      return <>{sitePicker}<ReportSheetsManager siteId={selectedSiteId} siteName={sites.find((s) => s.id === selectedSiteId)?.name} /></>;
    }
    if (current.key === "deployment_points") {
      return <>{sitePicker}<DeploymentPointsEditor siteId={selectedSiteId} /></>;
    }
    return (
      <>
        {sitePicker}
        {subToggle([{ v: "daily", label: "التقرير اليومي" }, { v: "incident", label: "الحوادث" }], defaultsSub, (v) => setDefaultsSub(v as "daily" | "incident"))}
        {defaultsSub === "daily" ? (
          <SiteReportDefaultsEditor siteId={selectedSiteId} />
        ) : (
          <IncidentDefaultsEditor siteId={selectedSiteId} />
        )}
      </>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center gap-2 p-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          {current && (
            <button onClick={() => setActive(null)} aria-label="رجوع" className="w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500">
              <ArrowRight size={17} />
            </button>
          )}
          <span className="flex-1 text-base font-bold text-brand-900">{current ? current.label : "الإعدادات"}</span>
          <button onClick={onClose} aria-label="إغلاق" className="w-7 h-7 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all">
            <X size={14} className="text-white" strokeWidth={2.5} />
          </button>
        </div>

        {!current ? (
          <div className="p-4 space-y-5">
            {sections.map((sec) => {
              const secItems = items.filter((i) => i.section === sec);
              if (secItems.length === 0) return null;
              return (
                <div key={sec}>
                  <p className="text-[11px] font-extrabold text-gray-400 mb-2 px-1">{SECTION_LABEL[sec]}</p>
                  <div className="space-y-1.5">
                    {secItems.map((it) => {
                      const Icon = it.icon;
                      return (
                        <button
                          key={it.key}
                          onClick={() => setActive(it.key)}
                          className="w-full flex items-center gap-3 bg-gray-50 hover:bg-gray-100 rounded-xl px-3.5 py-3 text-right transition-colors"
                        >
                          <span className="w-9 h-9 rounded-xl bg-white border border-gray-200 flex items-center justify-center shrink-0 text-brand-700">
                            <Icon size={16} />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-[13.5px] font-bold text-gray-800">{it.label}</span>
                            <span className="block text-[10.5px] text-gray-400 truncate">{it.hint}</span>
                          </span>
                          <ChevronLeft size={16} className="text-gray-300 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4">
            {content()}
          </div>
        )}
      </div>
    </div>
  );
}
