"use client";

import { useCallback,useEffect,useMemo,useState } from "react";
import { ChevronDown,FileText,Plus,Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { BigButton,ErrorNote,Field,INPUT } from "@/components/foundation/site-wizard/WizardBits";
import LogicalContractForm,{ type LogicalContract } from "./LogicalContractForm";

type Client = { id: string; name_ar: string };
type Opc = { id: string; name_ar: string };
type SiteContract = { id: string; site_id: string; site_name: string; client_id: string | null; logical_contract_id: string | null; status: string; created_at: string };
type Mode = null | "renew" | "opc" | "end" | "archive" | "reactivate";

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const money = (n: number | null) => (n ? n.toLocaleString("ar-EG") : null);

const STATUS_LABEL: Record<string, { text: string; cls: string }> = {
  active: { text: "نشط", cls: "bg-emerald-100 text-emerald-700" },
  expired: { text: "منتهي", cls: "bg-red-100 text-red-700" },
  archived: { text: "مؤرشف", cls: "bg-amber-100 text-amber-700" },
};

export default function ContractsManager({ canDelete = false }: { canDelete?: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [clients, setClients] = useState<Client[]>([]);
  const [opcs, setOpcs] = useState<Opc[]>([]);
  const [lcs, setLcs] = useState<LogicalContract[]>([]);
  const [siteContracts, setSiteContracts] = useState<SiteContract[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [newFor, setNewFor] = useState<string | null>(null);
  const [newOpc, setNewOpc] = useState("");
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showEnded, setShowEnded] = useState<Record<string, boolean>>({});
  const [panel, setPanel] = useState<{ id: string; mode: Mode }>({ id: "", mode: null });
  const [renewStart, setRenewStart] = useState(todayStr());
  const [renewEnd, setRenewEnd] = useState("");
  const [changeOpc, setChangeOpc] = useState("");
  const [changeStart, setChangeStart] = useState(todayStr());

  const load = useCallback(async () => {
    const [cRes, oRes, lRes, sRes] = await Promise.all([
      supabase.from("clients").select("id, name_ar").eq("status", "active").order("name_ar"),
      supabase.from("operating_companies").select("id, name_ar").eq("status", "active").order("name_ar"),
      supabase.from("logical_contracts").select("*"),
      supabase.from("contracts").select("id, site_id, status, created_at, logical_contract_id, sites(name_ar, client_id)").in("status", ["active", "expired", "archived"]),
    ]);
    setClients((cRes.data as Client[]) ?? []);
    setOpcs((oRes.data as Opc[]) ?? []);
    setLcs((lRes.data as LogicalContract[]) ?? []);
    type Row = { id: string; site_id: string; status: string; created_at: string; logical_contract_id: string | null; sites: { name_ar: string; client_id: string | null } | null };
    setSiteContracts(((sRes.data ?? []) as unknown as Row[]).map((r) => ({
      id: r.id, site_id: r.site_id, status: r.status, created_at: r.created_at,
      site_name: r.sites?.name_ar ?? "—", client_id: r.sites?.client_id ?? null, logical_contract_id: r.logical_contract_id,
    })));
    setLoading(false);
  }, [supabase]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("lc");
    if (id) setOpenId(id);
  }, []);

  const opcName = (id: string) => opcs.find((o) => o.id === id)?.name_ar ?? "—";
  const lcLabel = (lc: LogicalContract) => lc.name || opcName(lc.operating_company_id);

  async function createLc(clientId: string) {
    if (!newOpc) { setError("اختر شركة التشغيل"); return; }
    setBusy(true); setError("");
    const { data, error: err } = await supabase.from("logical_contracts").insert({
      client_id: clientId, operating_company_id: newOpc, name: newName.trim() || null,
      start_date: todayStr(), status: "active",
    }).select("id").single();
    setBusy(false);
    if (err || !data) { setError(err?.message || "تعذّر إنشاء العقد"); return; }
    setNewFor(null); setNewOpc(""); setNewName("");
    await load();
    setOpenId(data.id as string);
  }

  async function moveSite(siteContractId: string, lcId: string) {
    setError("");
    const { error: err } = await supabase.from("contracts").update({ logical_contract_id: lcId || null }).eq("id", siteContractId);
    if (err) setError(err.message);
    await load();
  }

  async function removeLc(lc: LogicalContract) {
    if (!confirm("حذف هذا العقد؟ تبقى مواقعه بلا عقد تجاري حتى تُنقل إلى عقد آخر.")) return;
    setError("");
    const { error: err } = await supabase.rpc("delete_logical_contract", { p_id: lc.id });
    if (err) { setError(err.message); return; }
    setOpenId(null);
    await load();
  }

  async function run(fn: () => PromiseLike<{ error: { message: string } | null; data?: unknown }>, after?: (data: unknown) => void) {
    setBusy(true); setError("");
    const res = await fn();
    setBusy(false);
    if (res.error) { setError(res.error.message); return; }
    setPanel({ id: "", mode: null });
    after?.(res.data);
    await load();
  }
  const setStatus = (lc: LogicalContract, status: "active" | "expired" | "archived") =>
    run(() => supabase.rpc("set_logical_contract_status", { p_id: lc.id, p_status: status }));
  const renew = (lc: LogicalContract) =>
    run(() => supabase.rpc("renew_logical_contract", { p_id: lc.id, p_start: renewStart, p_end: renewEnd || null }));
  const changeCompany = (lc: LogicalContract) =>
    run(() => supabase.rpc("change_logical_contract_opc", { p_id: lc.id, p_new_opc: changeOpc, p_start: changeStart }), (newId) => { if (typeof newId === "string") setOpenId(newId); });

  const openPanel = (id: string, mode: Mode) => { setError(""); setPanel((p) => (p.id === id && p.mode === mode ? { id: "", mode: null } : { id, mode })); };
  const actBtn = (on: boolean) => `py-2.5 rounded-xl text-sm font-bold border-2 active:scale-95 ${on ? "bg-brand-900 text-white border-brand-900" : "bg-white text-brand-900 border-gray-200"}`;

  if (loading) return <p className="text-center text-sm text-gray-400 py-16">جاري التحميل...</p>;

  function lcCard(lc: LogicalContract, clientLcs: LogicalContract[], clientSites: SiteContract[]) {
    const isActive = lc.status === "active";
    const st = STATUS_LABEL[lc.status] ?? { text: lc.status, cls: "bg-gray-100 text-gray-600" };
    const inLc = clientSites.filter((s) => s.logical_contract_id === lc.id);
    const linked = isActive
      ? inLc.filter((s) => s.status === "active")
      : Object.values(inLc.reduce<Record<string, SiteContract>>((m, s) => { if (!m[s.site_id] || m[s.site_id].created_at < s.created_at) m[s.site_id] = s; return m; }, {}));
    const open = openId === lc.id;
    const value = money(lc.contract_value);
    const here = panel.id === lc.id ? panel.mode : null;
    const targets = clientLcs.filter((o) => o.status === "active");
    return (
      <div key={lc.id} className={`bg-white rounded-3xl shadow-sm overflow-hidden ${isActive ? "" : "opacity-90"}`}>
        <button onClick={() => setOpenId(open ? null : lc.id)} className="w-full flex items-center gap-3 text-right px-4 py-3.5 active:bg-gray-50">
          <span className="w-11 h-11 rounded-xl bg-brand-50 text-brand-500 flex items-center justify-center shrink-0"><FileText size={20} /></span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2">
              <span className="block text-[15px] font-bold text-brand-900 truncate">{lcLabel(lc)}</span>
              {!isActive && <span className={`shrink-0 text-[10px] font-black rounded-full px-2 py-0.5 ${st.cls}`}>{st.text}</span>}
            </span>
            <span className="block text-xs text-gray-500 mt-0.5 truncate">
              {lc.name ? `${opcName(lc.operating_company_id)} · ` : ""}{linked.length} مواقع{value ? ` · ${value}` : ""}
            </span>
          </span>
          <ChevronDown size={18} className={`text-gray-300 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>

        {open && (
          <div className="px-4 pb-5 pt-1 space-y-5 border-t border-gray-100">
            <div className="pt-4 space-y-2">
              <p className="text-sm font-black text-brand-900">حالة العقد: <span className={`inline-block text-xs font-black rounded-full px-3 py-1 ${st.cls}`}>{st.text}</span></p>
              {isActive ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => openPanel(lc.id, "renew")} className={actBtn(here === "renew")}>تجديد العقد</button>
                    <button onClick={() => openPanel(lc.id, "opc")} className={actBtn(here === "opc")}>تغيير شركة التشغيل</button>
                    <button onClick={() => openPanel(lc.id, "end")} className={actBtn(here === "end")}>إنهاء العقد</button>
                    <button onClick={() => openPanel(lc.id, "archive")} className={actBtn(here === "archive")}>أرشفة العقد</button>
                  </div>
                  {here === "renew" && (
                    <div className="space-y-3 bg-gray-50 rounded-xl p-3">
                      <div className="grid grid-cols-2 gap-3">
                        <Field label="بداية الفترة الجديدة"><input type="date" value={renewStart} onChange={(e) => setRenewStart(e.target.value)} className={INPUT} /></Field>
                        <Field label="نهايتها"><input type="date" value={renewEnd} onChange={(e) => setRenewEnd(e.target.value)} className={INPUT} /></Field>
                      </div>
                      <p className="text-[11px] text-gray-500">يتحدّث تاريخ العقد، ويُفتح عقد جديد لكل موقع فيه ويُؤرشف السابق.</p>
                      <BigButton disabled={busy || !renewStart} onClick={() => renew(lc)}>{busy ? "جاري التنفيذ..." : "تجديد العقد"}</BigButton>
                    </div>
                  )}
                  {here === "opc" && (
                    <div className="space-y-3 bg-gray-50 rounded-xl p-3">
                      <Field label="شركة التشغيل الجديدة">
                        <select value={changeOpc} onChange={(e) => setChangeOpc(e.target.value)} className={INPUT}>
                          <option value="">اختر...</option>
                          {opcs.filter((o) => o.id !== lc.operating_company_id).map((o) => <option key={o.id} value={o.id}>{o.name_ar}</option>)}
                        </select>
                      </Field>
                      <Field label="تاريخ بداية التعاقد مع الشركة الجديدة"><input type="date" value={changeStart} onChange={(e) => setChangeStart(e.target.value)} className={INPUT} /></Field>
                      <p className="text-[11px] text-gray-500">تنتقل كل مواقع العقد إلى عقد الشركة الجديدة من هذا التاريخ، ويُسجَّل العقد الحالي «منتهي».</p>
                      <BigButton disabled={busy || !changeOpc || !changeStart} onClick={() => changeCompany(lc)}>{busy ? "جاري التنفيذ..." : "تغيير الشركة"}</BigButton>
                    </div>
                  )}
                  {(here === "end" || here === "archive") && (
                    <div className="space-y-3 bg-red-50 rounded-xl p-3">
                      <p className="text-sm text-red-700 font-bold">
                        {here === "end" ? "إنهاء العقد؟" : "أرشفة العقد؟"} سيُسجَّل العقد وعقود مواقعه ({linked.length}) {here === "end" ? "منتهية" : "مؤرشفة"}، وتبقى المواقع نفسها كما هي.
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <BigButton variant="danger" disabled={busy} onClick={() => setStatus(lc, here === "end" ? "expired" : "archived")}>{busy ? "جاري التنفيذ..." : "تأكيد"}</BigButton>
                        <BigButton variant="ghost" disabled={busy} onClick={() => setPanel({ id: "", mode: null })}>إلغاء</BigButton>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <BigButton disabled={busy} onClick={() => setStatus(lc, "active")}>{busy ? "جاري التنفيذ..." : "إعادة تفعيل العقد"}</BigButton>
              )}
            </div>

            <div><LogicalContractForm lc={lc} onSaved={() => load()} /></div>

            <div className="rounded-2xl bg-gray-50 p-4 space-y-2">
              <p className="text-sm font-black text-brand-900">{isActive ? "المواقع داخل العقد" : "المواقع التي كانت في العقد"} ({linked.length})</p>
              {linked.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2">
                  <span className="text-sm text-brand-900 truncate">{s.site_name}</span>
                  {isActive ? (
                    <select
                      value={s.logical_contract_id ?? ""} onChange={(e) => moveSite(s.id, e.target.value)}
                      aria-label="نقل الموقع إلى عقد" className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white max-w-[45%]"
                    >
                      {targets.map((o) => <option key={o.id} value={o.id}>{lcLabel(o)}</option>)}
                    </select>
                  ) : (
                    <span className={`text-[10px] font-black rounded-full px-2 py-0.5 ${(STATUS_LABEL[s.status] ?? st).cls}`}>{(STATUS_LABEL[s.status] ?? st).text}</span>
                  )}
                </div>
              ))}
              {linked.length === 0 && <p className="text-xs text-gray-400 text-center py-2">لا توجد مواقع في هذا العقد</p>}
            </div>

            {canDelete && (
              <button onClick={() => removeLc(lc)} className="w-full flex items-center justify-center gap-2 text-sm font-bold text-red-600 py-2.5 rounded-2xl border-2 border-red-100 active:scale-95">
                <Trash2 size={16} /> حذف العقد
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div dir="rtl" className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl font-black text-brand-900">العقود</h1>
        <p className="text-xs text-gray-500 mt-0.5">عقد العميل مع شركة التشغيل: بياناته، قيمته، مستحقاته، حالته، والمواقع التي يضمّها. هذا هو المكان الوحيد لإدارته.</p>
      </div>
      <ErrorNote text={error} />

      {clients.map((client) => {
        const clientLcs = lcs.filter((l) => l.client_id === client.id);
        const activeLcs = clientLcs.filter((l) => l.status === "active");
        const endedLcs = clientLcs.filter((l) => l.status !== "active");
        const clientSites = siteContracts.filter((s) => s.client_id === client.id);
        return (
          <section key={client.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-brand-900">{client.name_ar}</h2>
              <button
                onClick={() => { setNewFor(newFor === client.id ? null : client.id); setError(""); }}
                className="flex items-center gap-1.5 text-xs font-black text-brand-900 bg-brand-lime rounded-full px-4 py-2 active:scale-95"
              >
                <Plus size={14} strokeWidth={3} /> عقد جديد
              </button>
            </div>

            {newFor === client.id && (
              <div className="rounded-3xl border-2 border-dashed border-brand-sky bg-brand-sky-soft p-4 space-y-3">
                <Field label="شركة التشغيل" required>
                  <select value={newOpc} onChange={(e) => setNewOpc(e.target.value)} className={INPUT}>
                    <option value="">اختر...</option>
                    {opcs.map((o) => <option key={o.id} value={o.id}>{o.name_ar}</option>)}
                  </select>
                </Field>
                <Field label="اسم العقد" hint="اختياري — مثال: Automotive">
                  <input value={newName} onChange={(e) => setNewName(e.target.value)} className={INPUT} />
                </Field>
                <BigButton onClick={() => createLc(client.id)} disabled={busy}>{busy ? "جاري الإنشاء..." : "إنشاء العقد"}</BigButton>
              </div>
            )}

            {activeLcs.map((lc) => lcCard(lc, clientLcs, clientSites))}
            {activeLcs.length === 0 && newFor !== client.id && (
              <p className="text-xs text-gray-400 text-center py-3">لا توجد عقود نشطة لهذا العميل</p>
            )}

            {endedLcs.length > 0 && (
              <div className="space-y-3">
                <button
                  onClick={() => setShowEnded((m) => ({ ...m, [client.id]: !m[client.id] }))}
                  className="w-full flex items-center justify-between text-xs font-bold text-gray-500 px-2 py-1.5 active:scale-95"
                >
                  <span>عقود منتهية ومؤرشفة ({endedLcs.length})</span>
                  <ChevronDown size={16} className={`transition-transform ${showEnded[client.id] || endedLcs.some((l) => l.id === openId) ? "rotate-180" : ""}`} />
                </button>
                {(showEnded[client.id] || endedLcs.some((l) => l.id === openId)) && endedLcs.map((lc) => lcCard(lc, clientLcs, clientSites))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
