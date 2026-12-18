"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { generateCode } from "@/lib/utils/generateCode";
import LogoTool from "@/components/foundation/LogoTool";
import { Building2,ChevronUp,ChevronDown,X } from "lucide-react";

type Client = {
  id: string;
  code: string;
  name: string;
  name_ar: string;
  category: string | null;
  address: string | null;
  notes: string | null;
  status: string;
  logo_url: string | null;
  logo_dark_bg: boolean;
  rollup_single: boolean;
};

type Contact = {
  id: string;
  client_id: string;
  name: string;
  role: string | null;
  email: string | null;
  phone: string | null;
  is_primary: boolean;
  status: string;
};

export default function ClientsPage() {
  const supabase = createClient();
  const [clients, setClients] = useState<Client[]>([]);
  const [contacts, setContacts] = useState<Record<string, Contact[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientForm, setClientForm] = useState({
    name: "", name_ar: "", category: "", address: "", notes: "",
  });
  const [clientLogoUrl, setClientLogoUrl] = useState<string | null>(null);
  const [clientLogoDarkBg, setClientLogoDarkBg] = useState(false);
  const [clientRollupSingle, setClientRollupSingle] = useState(false);
  const [savingClient, setSavingClient] = useState(false);
  const [clientError, setClientError] = useState("");

  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [contactClientId, setContactClientId] = useState("");
  const [contactForm, setContactForm] = useState({
    name: "", role: "", email: "", phone: "", is_primary: false,
  });
  const [savingContact, setSavingContact] = useState(false);
  const [contactError, setContactError] = useState("");

  const loadClients = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: false });
    setClients((data as Client[]) ?? []);
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadClients(); }, [loadClients]);

  async function loadContacts(clientId: string) {
    const { data } = await supabase
      .from("client_contacts")
      .select("*")
      .eq("client_id", clientId)
      .order("is_primary", { ascending: false });
    setContacts((prev) => ({ ...prev, [clientId]: (data as Contact[]) ?? [] }));
  }

  async function toggleExpand(clientId: string) {
    if (expanded === clientId) {
      setExpanded(null);
    } else {
      setExpanded(clientId);
      if (!contacts[clientId]) await loadContacts(clientId);
    }
  }

  function openAddClient() {
    setEditingClient(null);
    setClientForm({ name: "", name_ar: "", category: "", address: "", notes: "" });
    setClientLogoUrl(null);
    setClientLogoDarkBg(false);
    setClientRollupSingle(false);
    setClientError("");
    setClientModal(true);
  }

  function openEditClient(client: Client) {
    setEditingClient(client);
    setClientForm({
      name: client.name,
      name_ar: client.name_ar,
      category: client.category ?? "",
      address: client.address ?? "",
      notes: client.notes ?? "",
    });
    setClientLogoUrl(client.logo_url ?? null);
    setClientLogoDarkBg(client.logo_dark_bg ?? false);
    setClientRollupSingle(client.rollup_single ?? false);
    setClientError("");
    setClientModal(true);
  }

  async function saveClient() {
    if (!clientForm.name_ar.trim()) { setClientError("الاسم بالعربية مطلوب"); return; }
    setSavingClient(true);
    setClientError("");

    const payload = {
      name: clientForm.name,
      name_ar: clientForm.name_ar,
      category: clientForm.category || null,
      address: clientForm.address || null,
      notes: clientForm.notes || null,
      logo_url: clientLogoUrl || null,
      logo_dark_bg: clientLogoDarkBg,
      rollup_single: clientRollupSingle,
    };

    if (editingClient) {
      const { error } = await supabase.from("clients").update(payload).eq("id", editingClient.id);
      if (error) { setClientError(error.message); setSavingClient(false); return; }
    } else {
      const code = await generateCode(supabase, "clients", "CLI");
      const { error } = await supabase.from("clients").insert({
        ...payload,
        code,
        status: "active",
      });
      if (error) { setClientError(error.message); setSavingClient(false); return; }
    }

    setSavingClient(false);
    setClientModal(false);
    loadClients();
  }

  async function toggleClientStatus(client: Client) {
    await supabase
      .from("clients")
      .update({ status: client.status === "active" ? "archived" : "active" })
      .eq("id", client.id);
    loadClients();
  }

  function openAddContact(clientId: string) {
    setEditingContact(null);
    setContactClientId(clientId);
    setContactForm({ name: "", role: "", email: "", phone: "", is_primary: false });
    setContactError("");
    setContactModal(true);
  }

  function openEditContact(contact: Contact) {
    setEditingContact(contact);
    setContactClientId(contact.client_id);
    setContactForm({
      name: contact.name,
      role: contact.role ?? "",
      email: contact.email ?? "",
      phone: contact.phone ?? "",
      is_primary: contact.is_primary,
    });
    setContactError("");
    setContactModal(true);
  }

  async function saveContact() {
    if (!contactForm.name.trim()) { setContactError("الاسم مطلوب"); return; }
    setSavingContact(true);
    setContactError("");

    const payload = {
      name: contactForm.name,
      role: contactForm.role || null,
      email: contactForm.email || null,
      phone: contactForm.phone || null,
      is_primary: contactForm.is_primary,
    };

    if (editingContact) {
      const { error } = await supabase.from("client_contacts").update(payload).eq("id", editingContact.id);
      if (error) { setContactError(error.message); setSavingContact(false); return; }
    } else {
      const { error } = await supabase.from("client_contacts").insert({
        ...payload,
        client_id: contactClientId,
        status: "active",
      });
      if (error) { setContactError(error.message); setSavingContact(false); return; }
    }

    setSavingContact(false);
    setContactModal(false);
    setContacts((prev) => { const next = { ...prev }; delete next[contactClientId]; return next; });
    loadContacts(contactClientId);
  }

  async function toggleContactStatus(contact: Contact) {
    await supabase
      .from("client_contacts")
      .update({ status: contact.status === "active" ? "archived" : "active" })
      .eq("id", contact.id);
    setContacts((prev) => { const next = { ...prev }; delete next[contact.client_id]; return next; });
    loadContacts(contact.client_id);
  }

  const active = clients.filter((c) => c.status === "active");
  const archived = clients.filter((c) => c.status === "archived");

  return (
    <div>
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">العملاء</h1>
          <p className="text-xs text-gray-500 mt-0.5">{active.length} عميل نشط</p>
        </div>
        <button
          onClick={openAddClient}
          className="bg-brand-900 text-white text-sm px-4 py-2 rounded-xl hover:bg-brand-700 font-medium"
        >
          + إضافة عميل
        </button>
      </div>

      {loading ? (
        <div className="text-center py-16 text-gray-400 text-sm">جاري التحميل...</div>
      ) : clients.length === 0 ? (
        <div className="text-center py-16">
          <Building2 size={40} className="mx-auto mb-3 text-brand-200" />
          <p className="text-gray-500 font-medium">لا يوجد عملاء بعد</p>
        </div>
      ) : (
        <>
          <div className="space-y-2">
            {active.map((client) => (
              <ClientCard
                key={client.id}
                client={client}
                contacts={contacts[client.id]}
                expanded={expanded === client.id}
                onExpand={() => toggleExpand(client.id)}
                onEdit={() => openEditClient(client)}
                onToggle={() => toggleClientStatus(client)}
                onAddContact={() => openAddContact(client.id)}
                onEditContact={openEditContact}
                onToggleContact={toggleContactStatus}
              />
            ))}
          </div>
          {archived.length > 0 && (
            <div className="mt-6">
              <p className="text-xs text-gray-400 font-medium mb-2">مؤرشف ({archived.length})</p>
              <div className="space-y-2 opacity-60">
                {archived.map((client) => (
                  <ClientCard
                    key={client.id}
                    client={client}
                    contacts={contacts[client.id]}
                    expanded={expanded === client.id}
                    onExpand={() => toggleExpand(client.id)}
                    onEdit={() => openEditClient(client)}
                    onToggle={() => toggleClientStatus(client)}
                    onAddContact={() => openAddContact(client.id)}
                    onEditContact={openEditContact}
                    onToggleContact={toggleContactStatus}
                  />
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {clientModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setClientModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-semibold text-gray-900">{editingClient ? "تعديل العميل" : "إضافة عميل"}</h3>
              <button onClick={() => setClientModal(false)} className="text-gray-400"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {clientError && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{clientError}</p>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">شعار العميل / المطوّر</label>
                <LogoTool supabase={supabase} value={clientLogoUrl} white={clientLogoDarkBg} folder="clients/"
                  onChange={(url, w) => { setClientLogoUrl(url); setClientLogoDarkBg(w); }} onError={setClientError} />
                {clientLogoUrl && (
                  <button type="button" onClick={() => setClientLogoUrl(null)} className="mt-2 text-xs text-red-500 hover:text-red-600">إزالة الشعار</button>
                )}
              </div>
              <label className="flex items-start gap-3 cursor-pointer bg-brand-50/60 border border-brand-100 rounded-xl p-3">
                <input type="checkbox" checked={clientRollupSingle} onChange={(e) => setClientRollupSingle(e.target.checked)} className="w-4 h-4 rounded accent-brand-900 mt-0.5" />
                <span className="text-xs text-gray-600">تجميع مواقع هذا العميل كموقع تعاقدي واحد في مؤشرات الإدارة (Insights). لا يؤثر على التمام أو الأحداث أو التقارير — كل موقع يفضل مستقل تشغيليًا.</span>
              </label>
              {[
                { key: "name_ar", label: "الاسم بالعربية", required: true, placeholder: "اسم العميل بالعربية" },
                { key: "name", label: "الاسم بالإنجليزية", placeholder: "Client name in English", ltr: true },
                { key: "category", label: "التصنيف", placeholder: "مثال: حكومي، خاص، شركة" },
                { key: "address", label: "العنوان", placeholder: "عنوان العميل" },
                { key: "notes", label: "ملاحظات", placeholder: "" },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {field.label} {field.required && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    value={clientForm[field.key as keyof typeof clientForm] as string}
                    onChange={(e) => setClientForm((f) => ({ ...f, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    dir={field.ltr ? "ltr" : undefined}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                  />
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t bg-gray-50 flex gap-2">
              <button onClick={saveClient} disabled={savingClient}
                className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {savingClient ? "جاري الحفظ..." : "حفظ"}
              </button>
              <button onClick={() => setClientModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0">
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}

      {contactModal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center" dir="rtl">
          <div className="absolute inset-0 bg-black/50" onClick={() => setContactModal(false)} />
          <div className="relative bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b">
              <h3 className="font-semibold text-gray-900">{editingContact ? "تعديل جهة الاتصال" : "إضافة جهة اتصال"}</h3>
              <button onClick={() => setContactModal(false)} className="text-gray-400"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {contactError && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{contactError}</p>
              )}
              {[
                { key: "name", label: "الاسم", required: true, placeholder: "الاسم الكامل" },
                { key: "role", label: "المنصب / الدور", placeholder: "مثال: مدير العمليات" },
                { key: "email", label: "البريد الإلكتروني", placeholder: "example@email.com", ltr: true },
                { key: "phone", label: "رقم الهاتف", placeholder: "+20 1xx xxxx xxxx", ltr: true },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {field.label} {field.required && <span className="text-red-500">*</span>}
                  </label>
                  <input
                    value={contactForm[field.key as keyof typeof contactForm] as string}
                    onChange={(e) => setContactForm((f) => ({ ...f, [field.key]: e.target.value }))}
                    placeholder={field.placeholder}
                    dir={field.ltr ? "ltr" : undefined}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                  />
                </div>
              ))}
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={contactForm.is_primary}
                  onChange={(e) => setContactForm((f) => ({ ...f, is_primary: e.target.checked }))}
                  className="w-4 h-4 rounded accent-brand-900"
                />
                <span className="text-sm text-gray-700">جهة الاتصال الرئيسية</span>
              </label>
            </div>
            <div className="px-5 py-3 border-t bg-gray-50 flex gap-2">
              <button onClick={saveContact} disabled={savingContact}
                className="flex-1 bg-brand-900 text-white py-2.5 rounded-xl text-sm font-medium hover:bg-brand-700 disabled:opacity-50">
                {savingContact ? "جاري الحفظ..." : "حفظ"}
              </button>
              <button onClick={() => setContactModal(false)} aria-label="إلغاء" className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0">
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ClientCard({
  client, contacts, expanded,
  onExpand, onEdit, onToggle,
  onAddContact, onEditContact, onToggleContact,
}: {
  client: Client;
  contacts?: Contact[];
  expanded: boolean;
  onExpand: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onAddContact: () => void;
  onEditContact: (c: Contact) => void;
  onToggleContact: (c: Contact) => void;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="px-4 py-3 flex items-center gap-3">
        {client.logo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={client.logo_url} alt="" className="w-14 h-11 rounded-lg object-contain p-1 shrink-0 bg-brand-900"
            style={client.logo_dark_bg ? undefined : { filter: "brightness(0) invert(1)" }} />
        )}
        <button onClick={onExpand} className="flex-1 min-w-0 text-right">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[11px] font-mono bg-brand-50 text-brand-900 px-1.5 py-0.5 rounded border border-brand-100">
              {client.code}
            </span>
            {client.category && (
              <span className="text-[11px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded">
                {client.category}
              </span>
            )}
            {client.rollup_single && (
              <span className="text-[11px] bg-brand-100 text-brand-700 px-1.5 py-0.5 rounded">موقع تعاقدي واحد</span>
            )}
          </div>
          <p className="text-sm font-medium text-gray-800">{client.name_ar}</p>
          {client.name && <p className="text-xs text-gray-400">{client.name}</p>}
          {client.address && <p className="text-xs text-gray-400 mt-0.5">{client.address}</p>}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={onExpand} className="text-gray-400 px-1">
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
          <button onClick={onEdit} className="text-xs text-brand-900 hover:text-brand-800 px-2 py-1.5 rounded-lg hover:bg-brand-50">
            تعديل
          </button>
          <button
            onClick={onToggle}
            className={`text-xs px-2 py-1.5 rounded-lg ${client.status === "active" ? "text-red-500 hover:bg-red-50" : "text-emerald-600 hover:bg-emerald-50"}`}
          >
            {client.status === "active" ? "أرشفة" : "استعادة"}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-gray-100 bg-gray-50 px-4 py-3">
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-semibold text-gray-600">جهات الاتصال</p>
            <button
              onClick={onAddContact}
              className="text-xs text-brand-900 bg-brand-50 hover:bg-brand-100 px-3 py-1.5 rounded-lg font-medium"
            >
              + إضافة
            </button>
          </div>
          {!contacts ? (
            <p className="text-xs text-gray-400 py-2">جاري التحميل...</p>
          ) : contacts.length === 0 ? (
            <p className="text-xs text-gray-400 py-2">لا توجد جهات اتصال بعد</p>
          ) : (
            <div className="space-y-2">
              {contacts.map((contact) => (
                <div key={contact.id} className="bg-white rounded-lg border border-gray-100 px-3 py-2 flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-sm font-medium text-gray-800">{contact.name}</p>
                      {contact.is_primary && (
                        <span className="text-[10px] bg-brand-100 text-brand-900 px-1.5 py-0.5 rounded-full">رئيسي</span>
                      )}
                    </div>
                    {contact.role && <p className="text-xs text-gray-500">{contact.role}</p>}
                    <div className="flex gap-3 mt-0.5">
                      {contact.phone && <p className="text-xs text-gray-400" dir="ltr">{contact.phone}</p>}
                      {contact.email && <p className="text-xs text-gray-400 truncate" dir="ltr">{contact.email}</p>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => onEditContact(contact)} className="text-xs text-brand-900 hover:bg-brand-50 px-1.5 py-1 rounded">تعديل</button>
                    <button
                      onClick={() => onToggleContact(contact)}
                      className={`text-xs px-1.5 py-1 rounded ${contact.status === "active" ? "text-red-400" : "text-emerald-500"}`}
                    >
                      {contact.status === "active" ? "أرشفة" : "استعادة"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
