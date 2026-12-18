"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { generateCode } from "@/lib/utils/generateCode";
import { syncSiteContractOperatingCompany } from "@/lib/utils/logicalContracts";
import { Field,INPUT,BigButton,ErrorNote } from "./WizardBits";
import { logoClass } from "@/lib/utils/logos";
import AddableSelect from "./AddableSelect";
import GeoTool from "./GeoTool";
import type { StepProps,WSite,WClient,WOpc,WCategory } from "./types";

const LogoTool = dynamic(() => import("@/components/foundation/LogoTool"), { ssr: false });

export default function StepBasics(
  props: StepProps & { onCreated: (site: WSite) => void; onClientAdded: (c: WClient) => void; onOpcAdded: (o: WOpc) => void; onCategoryAdded: (c: WCategory) => void },
) {
  const { supabase, site, ctx, refresh, goNext, onCreated, onClientAdded, onOpcAdded, onCategoryAdded } = props;
  const [form, setForm] = useState({
    name: site?.name ?? "", name_ar: site?.name_ar ?? "",
    client_id: site?.client_id ?? "", operating_company_id: site?.operating_company_id ?? "",
    city: site?.city ?? "", address: site?.address ?? "",
    geo_lat: site?.geo_lat?.toString() ?? "", geo_lng: site?.geo_lng?.toString() ?? "",
    site_category: site?.site_category ?? "", notes: site?.notes ?? "",
  });
  const [logoUrl, setLogoUrl] = useState<string | null>(site?.logo_url ?? null);
  const [logoWhite, setLogoWhite] = useState(site?.logo_dark_bg ?? false);
  const [fromClient, setFromClient] = useState(site?.logo_from_client ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const clientLogo = ctx.clients.find((c) => c.id === form.client_id && c.logo_url) ?? null;

  async function addClient(name: string) {
    const code = await generateCode(supabase, "clients", "CLI");
    const { data, error: err } = await supabase.from("clients")
      .insert({ code, name, name_ar: name, status: "active" }).select("id, name_ar, code, logo_url, logo_dark_bg").single();
    if (err || !data) return { error: err?.message || "تعذّرت الإضافة" };
    onClientAdded(data as WClient);
    return { id: (data as WClient).id };
  }
  async function addOpc(name: string) {
    const code = await generateCode(supabase, "operating_companies", "OPC");
    const { data, error: err } = await supabase.from("operating_companies")
      .insert({ code, name, name_ar: name, status: "active" }).select("id, name_ar, code").single();
    if (err || !data) return { error: err?.message || "تعذّرت الإضافة" };
    onOpcAdded(data as WOpc);
    return { id: (data as WOpc).id };
  }
  async function addCategory(name: string) {
    const code = await generateCode(supabase, "ref_site_categories", "SCA");
    const { data: last } = await supabase.from("ref_site_categories").select("display_order").order("display_order", { ascending: false }).limit(1).maybeSingle();
    const { data, error: err } = await supabase.from("ref_site_categories")
      .insert({ code, name, name_ar: name, status: "active", display_order: ((last?.display_order as number | null) ?? 0) + 1 }).select("id, name_ar").single();
    if (err || !data) return { error: err?.message || "تعذّرت الإضافة" };
    onCategoryAdded(data as WCategory);
    return { id: (data as WCategory).id };
  }

  async function save() {
    if (!form.name_ar.trim()) { setError("اسم الموقع بالعربية مطلوب"); return; }
    if (!form.client_id) { setError("اختر العميل"); return; }
    if (!form.operating_company_id) { setError("اختر شركة التشغيل"); return; }
    setSaving(true); setError("");
    const payload = {
      name: form.name.trim() || form.name_ar.trim(), name_ar: form.name_ar.trim(),
      client_id: form.client_id, operating_company_id: form.operating_company_id,
      address: form.address || null, city: form.city || null,
      geo_lat: form.geo_lat ? parseFloat(form.geo_lat) : null, geo_lng: form.geo_lng ? parseFloat(form.geo_lng) : null,
      site_category: form.site_category || null, notes: form.notes || null, logo_url: fromClient ? null : logoUrl, logo_dark_bg: fromClient ? false : logoWhite, logo_from_client: fromClient,
    };
    if (site) {
      const { error: err } = await supabase.from("sites").update(payload).eq("id", site.id);
      if (err) { setError(err.message); setSaving(false); return; }
      await syncSiteContractOperatingCompany(supabase, site.id, form.client_id, form.operating_company_id);
      await refresh();
      setSaving(false); goNext();
    } else {
      const code = await generateCode(supabase, "sites", "SIT");
      const { data, error: err } = await supabase.from("sites").insert({ ...payload, code, status: "active" }).select("*").single();
      if (err) { setError(err.message); setSaving(false); return; }
      setSaving(false);
      onCreated(data as WSite);
    }
  }

  return (
    <div className="space-y-5">
      <Field label="شعار الموقع" warn={!fromClient && !logoUrl ? "لم يُرفع شعار للموقع بعد وهو يظهر على الخريطة وفي التقارير" : undefined}>
        {clientLogo && (
          <div className="space-y-2 mb-3">
            <p className="text-xs text-gray-500">أي شعار يظهر لهذا الموقع؟</p>
            {([
              { v: true, title: "شعار العميل", desc: `يظهر شعار ${ctx.clients.find((c) => c.id === form.client_id)?.name_ar ?? "العميل"} للموقع، وأي تغيير لشعار العميل ينعكس عليه`, logo: true },
              { v: false, title: "شعار خاص بالموقع", desc: "ترفع شعارًا مختلفًا للموقع، مثل شعار الماركة أو المشروع", logo: false },
            ] as const).map((o) => (
              <button key={String(o.v)} type="button" onClick={() => setFromClient(o.v)}
                className={`w-full flex items-center gap-3 text-right rounded-2xl border-2 px-4 py-3 active:scale-[0.98] ${fromClient === o.v ? "bg-brand-lime-soft border-brand-lime" : "bg-white border-gray-200"}`}>
                <span className={`w-5 h-5 rounded-full border-2 shrink-0 flex items-center justify-center ${fromClient === o.v ? "border-brand-900" : "border-gray-300"}`}>
                  {fromClient === o.v && <span className="w-2.5 h-2.5 rounded-full bg-brand-900" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-brand-900">{o.title}</span>
                </span>
                {o.logo && (
                  <span className="w-12 h-12 rounded-xl bg-brand-900 flex items-center justify-center shrink-0">
                    <img src={clientLogo.logo_url!} alt="" className={`max-w-full max-h-8 object-contain ${logoClass(clientLogo.logo_dark_bg, "dark")}`} />
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {!fromClient && (
          <LogoTool supabase={supabase} value={logoUrl} white={logoWhite} onChange={(u, w) => { setLogoUrl(u); setLogoWhite(w); }} onError={setError} />
        )}
        <a href="/developer/foundation/logos" className="inline-block mt-2 text-[11px] font-bold text-brand-sky-dark">فتح مكتبة الشعارات</a>
      </Field>

      <Field label="اسم الموقع بالعربية" required>
        <input value={form.name_ar} onChange={(e) => set("name_ar", e.target.value)} className={INPUT} placeholder="مثال: كيفا" />
      </Field>
      <Field label="اسم الموقع بالإنجليزية">
        <input value={form.name} onChange={(e) => set("name", e.target.value)} className={INPUT} dir="ltr" placeholder="Keeva" />
      </Field>

      <Field label="العميل" required>
        <AddableSelect value={form.client_id} onChange={(v) => set("client_id", v)} options={ctx.clients.map((c) => ({ id: c.id, name: c.name_ar }))}
          placeholder="اختر العميل..." addLabel="عميل جديد" addPlaceholder="اسم العميل" onAdd={addClient} />
      </Field>

      <Field label="شركة التشغيل" required>
        <AddableSelect value={form.operating_company_id} onChange={(v) => set("operating_company_id", v)} options={ctx.opcs.map((o) => ({ id: o.id, name: o.name_ar }))}
          placeholder="اختر شركة التشغيل..." addLabel="شركة تشغيل جديدة" addPlaceholder="اسم شركة التشغيل" onAdd={addOpc} />
      </Field>

      <Field label="المدينة">
        <input value={form.city} onChange={(e) => set("city", e.target.value)} className={INPUT} placeholder="القاهرة" />
      </Field>
      <Field label="التصنيف">
        <AddableSelect value={form.site_category} onChange={(v) => set("site_category", v)} options={ctx.categories.map((c) => ({ id: c.id, name: c.name_ar }))}
          placeholder="—" addLabel="تصنيف جديد" addPlaceholder="اسم التصنيف" onAdd={addCategory} />
      </Field>
      <Field label="العنوان">
        <input value={form.address} onChange={(e) => set("address", e.target.value)} className={INPUT} />
      </Field>
      <Field label="الموقع على الخريطة" warn={form.geo_lat && form.geo_lng ? undefined : "لم يُحدَّد موقع على الخريطة بعد وبدونه لا يظهر الموقع في شاشة (Insights)"}>
        <GeoTool lat={form.geo_lat} lng={form.geo_lng} hint={[form.name || form.name_ar, form.city].filter(Boolean).join(" ")}
          onPick={(la, ln) => setForm((f) => ({ ...f, geo_lat: la, geo_lng: ln }))} />
        <div className="grid grid-cols-2 gap-3 mt-3">
          <input value={form.geo_lat} onChange={(e) => set("geo_lat", e.target.value)} type="number" step="any" className={INPUT} dir="ltr" placeholder="خط العرض" aria-label="خط العرض" />
          <input value={form.geo_lng} onChange={(e) => set("geo_lng", e.target.value)} type="number" step="any" className={INPUT} dir="ltr" placeholder="خط الطول" aria-label="خط الطول" />
        </div>
      </Field>
      <Field label="ملاحظات">
        <textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={2} className={INPUT + " resize-none"} />
      </Field>

      <ErrorNote text={error} />
      <BigButton onClick={save} disabled={saving}>{saving ? "جاري الحفظ..." : site ? "حفظ والتالي" : "ابدأ — حفظ الموقع"}</BigButton>
    </div>
  );
}
