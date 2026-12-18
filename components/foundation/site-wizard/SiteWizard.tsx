"use client";

import { useCallback,useEffect,useMemo,useState } from "react";
import { useRouter,useSearchParams } from "next/navigation";
import { ArrowRight,Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { EMPTY_READINESS,fetchSiteReadiness,stepDone,type SiteReadiness } from "@/lib/utils/siteReadiness";
import { ProgressRing } from "./WizardBits";
import StepBasics from "./StepBasics";
import StepContract from "./StepContract";
import StepStructure from "./StepStructure";
import StepTeam from "./StepTeam";
import StepPlace from "./StepPlace";
import StepReports from "./StepReports";
import StepReview,{ STEP_DEFS } from "./StepReview";
import type { StepProps,WCategory,WClient,WizardCtx,WOpc,WSite,WUser } from "./types";

const SUBTITLES = [
  "",
  "",
  "",
  "",
  "",
  "",
  "نظرة أخيرة قبل التشغيل",
];

export default function SiteWizard({ siteId }: { siteId: string }) {
  const desk = false;
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const search = useSearchParams();
  const isNew = siteId === "new";

  const [site, setSite] = useState<WSite | null>(null);
  const [ctx, setCtx] = useState<WizardCtx>({ clients: [], opcs: [], users: [], categories: [], otherSites: [] });
  const [readiness, setReadiness] = useState<SiteReadiness>(EMPTY_READINESS);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [stepChosen, setStepChosen] = useState(false);

  const load = useCallback(async (sid: string | null) => {
    const [clientsRes, opcsRes, usersRes, catsRes, sitesRes] = await Promise.all([
      supabase.from("clients").select("id, name_ar, code, logo_url, logo_dark_bg").eq("status", "active").order("name_ar"),
      supabase.from("operating_companies").select("id, name_ar, code").eq("status", "active").order("name_ar"),
      supabase.from("users").select("id, full_name_ar, full_name, access_role").eq("status", "active").order("full_name_ar"),
      supabase.from("ref_site_categories").select("id, name_ar").eq("status", "active").order("display_order"),
      supabase.from("sites").select("*").order("created_at", { ascending: false }),
    ]);
    const all = (sitesRes.data ?? []) as WSite[];
    setCtx({
      clients: (clientsRes.data ?? []) as WClient[],
      opcs: (opcsRes.data ?? []) as WOpc[],
      users: (usersRes.data ?? []) as WUser[],
      categories: (catsRes.data ?? []) as WCategory[],
      otherSites: all.filter((s) => s.id !== sid && s.status === "active").map((s) => ({ id: s.id, name_ar: s.name_ar })),
    });
    const cur = sid ? all.find((s) => s.id === sid) ?? null : null;
    setSite(cur);
    const r = cur ? await fetchSiteReadiness(supabase, cur.id) : EMPTY_READINESS;
    setReadiness(r);
    return r;
  }, [supabase]);

  useEffect(() => {
    (async () => {
      const r = await load(isNew ? null : siteId);
      const q = parseInt(search.get("step") ?? "", 10);
      if (!isNew && !stepChosen) {
        if (q >= 1 && q <= STEP_DEFS.length) setStep(q - 1);
        else {
          const firstMissing = STEP_DEFS.findIndex((s) => s.required && !stepDone(s.key, r));
          setStep(firstMissing === -1 ? STEP_DEFS.length - 1 : firstMissing);
        }
        setStepChosen(true);
      }
      setLoading(false);
    })();
  }, [siteId]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => { await load(site?.id ?? (isNew ? null : siteId)); }, [load, site?.id, isNew, siteId]);
  const goNext = useCallback(() => { setStep((s) => Math.min(s + 1, STEP_DEFS.length - 1)); window.scrollTo({ top: 0, behavior: "smooth" }); }, []);
  const jump = (i: number) => { if (site) { setStep(i); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  const leave = () => router.push("/developer/foundation/sites");

  const requiredSteps = STEP_DEFS.filter((s) => s.required);
  const doneCount = requiredSteps.filter((s) => stepDone(s.key, readiness)).length;

  const common: StepProps = { supabase, site, ctx, readiness, refresh, goNext };

  if (loading) return <p className="text-center text-sm text-gray-400 py-20">جاري التحميل...</p>;
  if (!isNew && !site) return (
    <div className="text-center py-20 space-y-3">
      <p className="text-gray-500">الموقع غير موجود</p>
      <button onClick={leave} className="text-sm font-bold text-brand-sky-dark">رجوع للمواقع</button>
    </div>
  );

  const def = STEP_DEFS[step];

  return (
    <div className={desk ? "max-w-5xl mx-auto grid grid-cols-[280px_1fr] gap-6 items-start" : "max-w-xl mx-auto"} dir="rtl">
      <div className={`rounded-3xl bg-brand-900 text-white px-5 pt-4 pb-5 relative overflow-hidden ${desk ? "sticky top-6" : ""}`}>
        <span aria-hidden className="absolute -bottom-10 -left-8 flex gap-2 opacity-[0.08] pointer-events-none">
          <span className="w-28 h-28 rotate-45 rounded-2xl bg-brand-sky" /><span className="w-28 h-28 rotate-45 rounded-2xl bg-brand-lime" />
        </span>
        <div className="flex items-center gap-3 relative">
          <button onClick={leave} aria-label="رجوع" className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center shrink-0 active:scale-90">
            <ArrowRight size={18} />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-white/50 font-bold">{site ? site.code : "موقع جديد"}</p>
            <p className="text-lg font-black truncate">{site?.name_ar || "ابدأ بإضافة موقع"}</p>
          </div>
          <ProgressRing done={doneCount} total={requiredSteps.length} />
        </div>

        <div className={desk ? "flex flex-col gap-1 mt-5 relative" : "flex items-start justify-between mt-5 relative"}>
          {STEP_DEFS.map((s, i) => {
            const done = site ? stepDone(s.key, readiness) : false;
            const active = i === step;
            return (
              <button
                key={s.key} onClick={() => jump(i)} disabled={!site}
                className={desk ? `flex flex-row items-center gap-3 w-full rounded-xl px-2 py-2 disabled:opacity-40 ${active ? "bg-white/10" : "hover:bg-white/5"}` : "flex flex-col items-center gap-1.5 flex-1 min-w-0 disabled:opacity-40"}
              >
                <span className={`relative w-9 h-9 rounded-full flex items-center justify-center text-sm font-black transition-all ${
                  active ? "bg-brand-lime text-brand-900 scale-110 ring-4 ring-brand-lime/25"
                    : done ? "bg-brand-lime/90 text-brand-900" : "bg-white/12 text-white/60"}`}>
                  {done && !active ? <Check size={16} strokeWidth={3} /> : i + 1}
                  {site && !done && s.key !== "review" && (
                    <span aria-label="بيانات ناقصة" className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-brand-900" />
                  )}
                </span>
                <span className={`${desk ? "text-[13px]" : "text-[10px]"} font-bold truncate max-w-full ${active ? "text-brand-lime" : "text-white/45"}`}>{desk ? s.title : s.short}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
      <div className={`${desk ? "" : "mt-4"} mb-3 px-1`}>
        <h2 className="text-xl font-black text-brand-900">{def.title}</h2>
        {SUBTITLES[step] && <p className="text-xs text-gray-500 mt-0.5">{SUBTITLES[step]}</p>}
      </div>

      <div className="bg-white rounded-3xl shadow-sm px-5 py-5">
        {step === 0 && (
          <StepBasics
            key={site?.id ?? "new"} {...common}
            onCreated={(s) => { setSite(s); router.replace(`/developer/foundation/sites/${s.id}?step=2`); }}
            onClientAdded={(c) => setCtx((x) => ({ ...x, clients: [...x.clients, c].sort((a, b) => a.name_ar.localeCompare(b.name_ar)) }))}
            onOpcAdded={(o) => setCtx((x) => ({ ...x, opcs: [...x.opcs, o].sort((a, b) => a.name_ar.localeCompare(b.name_ar)) }))}
            onCategoryAdded={(c) => setCtx((x) => ({ ...x, categories: [...x.categories, c] }))}
          />
        )}
        {step === 1 && <StepContract {...common} />}
        {step === 2 && <StepStructure {...common} />}
        {step === 3 && <StepTeam {...common} />}
        {step === 4 && <StepPlace {...common} />}
        {step === 5 && <StepReports {...common} />}
        {step === 6 && <StepReview {...common} onJump={jump} onFinish={leave} onChanged={refresh} />}
      </div>

      {step > 0 && step < STEP_DEFS.length - 1 && (
        <button onClick={() => setStep(step - 1)} className="mt-3 w-full text-sm font-bold text-gray-400 py-2">السابق</button>
      )}

      </div>
    </div>
  );
}
