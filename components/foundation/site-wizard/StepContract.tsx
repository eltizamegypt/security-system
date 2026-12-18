"use client";

import Link from "next/link";
import { useEffect,useState } from "react";
import { generateCode } from "@/lib/utils/generateCode";
import { resolveLogicalContractId } from "@/lib/utils/logicalContracts";
import { Field,INPUT,BigButton,ErrorNote,Section } from "./WizardBits";
import type { StepProps } from "./types";

type Contract = { id: string; code: string; status: string; logical_contract_id: string | null };
type Lc = { id: string; name: string | null; operating_company_id: string; status: string; start_date: string | null; end_date: string | null };

const STATUS: Record<string, { text: string; cls: string }> = {
  active: { text: "نشط", cls: "bg-emerald-100 text-emerald-700" },
  draft: { text: "مسودة", cls: "bg-amber-100 text-amber-700" },
  expired: { text: "منتهي", cls: "bg-red-100 text-red-700" },
  archived: { text: "مؤرشف", cls: "bg-amber-100 text-amber-700" },
};

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function StepContract({ supabase, site, ctx, refresh, goNext }: StepProps) {
  const [contract, setContract] = useState<Contract | null>(null);
  const [lcs, setLcs] = useState<Lc[]>([]);
  const [siteCount, setSiteCount] = useState(0);
  const [pick, setPick] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    if (!site) return;
    const [{ data: c }, { data: l }] = await Promise.all([
      supabase.from("contracts").select("id, code, status, logical_contract_id").eq("site_id", site.id)
        .neq("status", "archived").order("created_at", { ascending: false }).limit(1).maybeSingle(),
      site.client_id
        ? supabase.from("logical_contracts").select("id, name, operating_company_id, status, start_date, end_date").eq("client_id", site.client_id)
        : Promise.resolve({ data: [] as Lc[] }),
    ]);
    const cur = (c as Contract | null) ?? null;
    setContract(cur);
    setLcs((l as Lc[]) ?? []);
    if (cur?.logical_contract_id) {
      const { count } = await supabase.from("contracts").select("id", { count: "exact", head: true }).eq("logical_contract_id", cur.logical_contract_id).eq("status", "active");
      setSiteCount(count ?? 0);
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, [site?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!site) return null;

  const opcName = (id: string) => ctx.opcs.find((o) => o.id === id)?.name_ar ?? "—";
  const lcLabel = (l: Lc) => l.name || opcName(l.operating_company_id);
  const activeLcs = lcs.filter((l) => l.status === "active");
  const current = lcs.find((l) => l.id === contract?.logical_contract_id) ?? null;

  async function link() {
    if (!site) return;
    if (!site.client_id || !site.operating_company_id) { setError("ارجع للمرحلة الأولى واختر العميل وشركة التشغيل"); return; }
    setSaving(true); setError("");
    try {
      let lc = activeLcs.find((l) => l.id === pick) ?? null;
      if (!lc) {
        const id = await resolveLogicalContractId(supabase, site.client_id, site.operating_company_id);
        if (!id) throw new Error("تعذّر تجهيز العقد التجاري");
        lc = { id, name: null, operating_company_id: site.operating_company_id, status: "active", start_date: null, end_date: null };
      }
      const code = await generateCode(supabase, "contracts", "CTR");
      const { error: err } = await supabase.from("contracts").insert({
        code, site_id: site.id, operating_company_id: lc.operating_company_id,
        start_date: lc.start_date ?? todayStr(), end_date: lc.end_date, status: "active", logical_contract_id: lc.id,
      });
      if (err) throw err;
      if (lc.operating_company_id !== site.operating_company_id) {
        await supabase.from("sites").update({ operating_company_id: lc.operating_company_id }).eq("id", site.id);
      }
      await refresh();
      await load();
    } catch (e) {
      setError((e as { message?: string } | null)?.message || "تعذّر ربط الموقع بالعقد");
    }
    setSaving(false);
  }

  async function move(toId: string) {
    if (!contract) return;
    setError("");
    const target = activeLcs.find((l) => l.id === toId);
    const { error: err } = await supabase.from("contracts").update({
      logical_contract_id: toId, ...(target ? { operating_company_id: target.operating_company_id } : {}), updated_at: new Date().toISOString(),
    }).eq("id", contract.id);
    if (err) { setError(err.message); return; }
    if (target && target.operating_company_id !== site?.operating_company_id) {
      await supabase.from("sites").update({ operating_company_id: target.operating_company_id }).eq("id", site!.id);
    }
    await refresh();
    await load();
  }

  if (loading) return <p className="text-center text-sm text-gray-400 py-10">جاري التحميل...</p>;

  if (!contract) {
    return (
      <div className="space-y-5">
        <Section title="ربط الموقع بعقد" hint="الموقع بلا عقد حاليًا. اربطه بعقد قائم للعميل أو اتركه تلقائيًا (عميل × شركة التشغيل).">
          <Field label="العقد">
            <select value={pick} onChange={(e) => setPick(e.target.value)} className={INPUT}>
              <option value="">تلقائي — عميل × شركة التشغيل المختارة</option>
              {activeLcs.map((l) => <option key={l.id} value={l.id}>{lcLabel(l)}</option>)}
            </select>
          </Field>
          <ErrorNote text={error} />
          <BigButton onClick={link} disabled={saving}>{saving ? "جاري الربط..." : "ربط الموقع بالعقد"}</BigButton>
        </Section>
        <p className="text-[11px] text-gray-400 text-center">بيانات العقد (التواريخ والقيمة والملف) والتجديد والإنهاء من شاشة «العقود».</p>
      </div>
    );
  }

  const st = STATUS[contract.status] ?? { text: contract.status, cls: "bg-gray-100 text-gray-600" };
  const period = current ? `${current.start_date ?? "—"} ← ${current.end_date ?? "مفتوح"}` : "—";
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 bg-gray-50 rounded-2xl px-4 py-3">
        <div>
          <p className="text-[10px] font-bold text-gray-400">رقم عقد الموقع</p>
          <p dir="ltr" className="text-sm font-black text-brand-900 tracking-wide">{contract.code}</p>
        </div>
        <div className="text-left">
          <p className="text-[10px] font-bold text-gray-400">الحالة</p>
          <span className={`inline-block mt-0.5 text-xs font-black rounded-full px-3 py-1 ${st.cls}`}>{st.text}</span>
        </div>
      </div>

      <Section title="العقد الذي يتبعه الموقع" hint={siteCount > 1 ? `هذا العقد يضم ${siteCount} مواقع` : undefined}>
        {current ? (
          <div className="rounded-xl bg-white border border-gray-100 p-3 space-y-1.5 text-sm">
            <div className="flex justify-between gap-3"><span className="text-gray-400">العقد</span><span className="font-bold text-brand-900">{lcLabel(current)}</span></div>
            <div className="flex justify-between gap-3"><span className="text-gray-400">شركة التشغيل</span><span className="font-bold text-brand-900">{opcName(current.operating_company_id)}</span></div>
            <div className="flex justify-between gap-3"><span className="text-gray-400">المدة</span><span dir="ltr" className="font-bold text-brand-900">{period}</span></div>
          </div>
        ) : (
          <p className="text-sm text-amber-700 bg-amber-50 rounded-xl px-3 py-2">عقد الموقع غير مرتبط بعقد تجاري.</p>
        )}
        {activeLcs.length > 1 && (
          <Field label="نقل الموقع إلى عقد آخر">
            <select value={current?.id ?? ""} onChange={(e) => move(e.target.value)} className={INPUT}>
              {!current && <option value="">اختر...</option>}
              {activeLcs.map((l) => <option key={l.id} value={l.id}>{lcLabel(l)}</option>)}
            </select>
          </Field>
        )}
        <ErrorNote text={error} />
        {current && (
          <Link href={`/developer/foundation/contracts?lc=${current.id}`} className="block text-center py-2.5 rounded-xl text-sm font-bold border-2 border-gray-200 text-brand-900 bg-white active:scale-95">
            فتح العقد في شاشة «العقود» (التواريخ · القيمة · التجديد · الإنهاء · الأرشفة)
          </Link>
        )}
      </Section>

      <BigButton onClick={goNext}>التالي</BigButton>
    </div>
  );
}
