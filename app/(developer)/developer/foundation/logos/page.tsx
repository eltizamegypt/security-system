"use client";

import { useCallback,useEffect,useMemo,useState } from "react";
import { Building2,ChevronDown,Link2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import LogoTool from "@/components/foundation/LogoTool";
import { logoClass,resolveSiteLogo } from "@/lib/utils/logos";

type Client = { id: string; name_ar: string; logo_url: string | null; logo_dark_bg: boolean };
type Site = { id: string; name_ar: string; client_id: string | null; logo_url: string | null; logo_dark_bg: boolean; logo_from_client: boolean };
type Brand = { id: string; name: string; logo_url: string | null; logo_dark_bg: boolean; status: string };
type Kind = "client" | "site" | "brand";

function Tile({ url, white }: { url: string | null; white: boolean }) {
  return (
    <span className="w-14 h-12 rounded-xl bg-brand-900 flex items-center justify-center overflow-hidden shrink-0">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className={`max-w-full max-h-9 object-contain p-0.5 ${logoClass(white, "dark")}`} />
        : <Building2 size={18} className="text-white/30" />}
    </span>
  );
}

export default function LogosLibraryPage() {
  const supabase = useMemo(() => createClient(), []);
  const [clients, setClients] = useState<Client[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [c, s, b] = await Promise.all([
      supabase.from("clients").select("id, name_ar, logo_url, logo_dark_bg").eq("status", "active").order("name_ar"),
      supabase.from("sites").select("id, name_ar, client_id, logo_url, logo_dark_bg, logo_from_client").eq("status", "active").order("name_ar"),
      supabase.from("insight_brand_logos").select("id, name, logo_url, logo_dark_bg, status").order("display_order"),
    ]);
    setClients((c.data ?? []) as Client[]);
    setSites((s.data ?? []) as Site[]);
    setBrands((b.data ?? []) as Brand[]);
    setLoading(false);
  }, [supabase]);
  useEffect(() => { load(); }, [load]);

  const clientOf = (id: string | null) => clients.find((c) => c.id === id) ?? null;

  async function save(kind: Kind, id: string, url: string, white: boolean) {
    setError("");
    const table = kind === "client" ? "clients" : kind === "site" ? "sites" : "insight_brand_logos";
    const patch = kind === "site" ? { logo_url: url, logo_dark_bg: white, logo_from_client: false } : { logo_url: url, logo_dark_bg: white };
    const { error: err } = await supabase.from(table).update(patch).eq("id", id);
    if (err) { setError(err.message); return; }
    await load();
  }
  async function setFromClient(siteId: string, v: boolean) {
    setError("");
    const { error: err } = await supabase.from("sites").update({ logo_from_client: v }).eq("id", siteId);
    if (err) setError(err.message);
    await load();
  }

  const siteMissing = sites.filter((s) => !resolveSiteLogo(s, clientOf(s.client_id)));
  const clientMissing = clients.filter((c) => !c.logo_url);

  if (loading) return <p className="text-center text-sm text-gray-400 py-16">جاري التحميل...</p>;

  const Row = ({ id, kind, name, sub, badge, url, white, missing, children }: {
    id: string; kind: Kind; name: string; sub?: string; badge?: { text: string; own: boolean }; url: string | null; white: boolean; missing: boolean; children: React.ReactNode;
  }) => {
    const key = `${kind}:${id}`;
    const isOpen = open === key;
    return (
      <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
        <button onClick={() => setOpen(isOpen ? null : key)} className="w-full flex items-center gap-3 text-right px-3.5 py-3 active:bg-gray-50">
          <Tile url={url} white={white} />
          <span className="flex-1 min-w-0">
            <span className="block text-[14px] font-bold text-brand-900 truncate">{name}</span>
            {sub && <span className="block text-[11px] text-gray-500 truncate">{sub}</span>}
            {badge && !missing && (
              <span className={`inline-block mt-1 text-[10px] font-black rounded-full px-2 py-0.5 ${badge.own ? "bg-brand-lime-soft text-brand-lime-dark" : "bg-brand-sky-soft text-brand-sky-dark"}`}>{badge.text}</span>
            )}
          </span>
          {missing && <span className="text-[10px] font-black text-amber-700 bg-amber-100 rounded-full px-2 py-0.5 shrink-0">ناقص</span>}
          <ChevronDown size={16} className={`text-gray-300 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </button>
        {isOpen && <div className="px-3.5 pb-4 pt-1 space-y-3 border-t border-gray-100">{children}</div>}
      </div>
    );
  };

  return (
    <div dir="rtl" className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-black text-brand-900">مكتبة الشعارات</h1>
        <p className="text-xs text-gray-500 mt-0.5">كل شعارات النظام في مكان واحد. غيّر الشعار هنا فيتحدّث في Insights والتقارير والخريطة.</p>
        {(siteMissing.length > 0 || clientMissing.length > 0) && (
          <p className="mt-3 text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            ناقص: {clientMissing.length > 0 && `${clientMissing.length} عميل`}{clientMissing.length > 0 && siteMissing.length > 0 && " · "}{siteMissing.length > 0 && `${siteMissing.length} موقع`}
          </p>
        )}
        {error && <p className="mt-3 text-sm text-red-600 bg-red-50 px-4 py-2.5 rounded-xl">{error}</p>}
      </div>

      <section className="space-y-2.5">
        <h2 className="text-sm font-black text-brand-900">العملاء ({clients.length})</h2>
        {clients.map((c) => (
          <Row key={c.id} id={c.id} kind="client" name={c.name_ar} url={c.logo_url} white={c.logo_dark_bg} missing={!c.logo_url}>
            <LogoTool supabase={supabase} value={c.logo_url} white={c.logo_dark_bg} folder="clients/" onChange={(u, w) => save("client", c.id, u, w)} onError={setError} />
          </Row>
        ))}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-black text-brand-900">المواقع ({sites.length})</h2>
          <p className="text-[11px] text-gray-500 mt-0.5">مجمّعة تحت عميلها. الشارة تقول أي شعار يظهر للموقع: «شعار العميل» يعني الموقع يعرض نفس شعار عميله الظاهر فوقه، و«شعار الموقع» يعني له شعار خاص به.</p>
        </div>
        {[...clients.map((c) => ({ client: c as Client | null, items: sites.filter((s) => s.client_id === c.id) })),
          { client: null as Client | null, items: sites.filter((s) => !clientOf(s.client_id)) }]
          .filter((g) => g.items.length > 0).map((g) => (
          <div key={g.client?.id ?? "none"} className="space-y-2">
            <div className="flex items-center gap-2 px-1">
              <Tile url={g.client?.logo_url ?? null} white={g.client?.logo_dark_bg ?? false} />
              <div>
                <p className="text-[10px] font-bold text-gray-400">العميل</p>
                <p className="text-[13px] font-black text-brand-900">{g.client?.name_ar ?? "بدون عميل"}</p>
              </div>
            </div>
            <div className="space-y-2 border-r-2 border-brand-lime/60 pr-3 mr-6">
              {g.items.map((s) => {
                const cl = clientOf(s.client_id);
                const ref = resolveSiteLogo(s, cl);
                return (
                  <Row key={s.id} id={s.id} kind="site" name={s.name_ar}
                    badge={ref ? { text: s.logo_from_client ? "شعار العميل" : "شعار الموقع", own: !s.logo_from_client } : undefined}
                    url={ref?.url ?? null} white={ref?.white ?? false} missing={!ref}>
                    {cl?.logo_url && (
                      <button type="button" onClick={() => setFromClient(s.id, !s.logo_from_client)}
                        className={`w-full flex items-center gap-2 rounded-2xl border-2 px-4 py-3 text-sm font-bold active:scale-[0.98] ${s.logo_from_client ? "bg-brand-lime-soft border-brand-lime text-brand-900" : "bg-white border-gray-200 text-gray-600"}`}>
                        <Link2 size={16} /> {s.logo_from_client ? "يستخدم شعار العميل — اضغط لشعار خاص" : "استخدم شعار العميل"}
                      </button>
                    )}
                    {!s.logo_from_client && (
                      <LogoTool supabase={supabase} value={s.logo_url} white={s.logo_dark_bg} onChange={(u, w) => save("site", s.id, u, w)} onError={setError} />
                    )}
                  </Row>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-brand-900">براندات شريط الشركاء ({brands.length})</h2>
          <a href="/developer/foundation/brand-logos" className="text-xs font-bold text-brand-sky-dark">الأسماء والترتيب والأرشفة</a>
        </div>
        {brands.map((b) => (
          <Row key={b.id} id={b.id} kind="brand" name={b.name} sub={b.status === "active" ? undefined : "مؤرشف"} url={b.logo_url} white={b.logo_dark_bg} missing={!b.logo_url}>
            <LogoTool supabase={supabase} value={b.logo_url} white={b.logo_dark_bg} folder="brands/" onChange={(u, w) => save("brand", b.id, u, w)} onError={setError} />
          </Row>
        ))}
      </section>
    </div>
  );
}
