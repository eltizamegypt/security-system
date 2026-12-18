"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Users,Pencil,Archive,X,Camera,Loader2 } from "lucide-react";
import { compressImage } from "@/lib/utils/image";

type UserRow = {
  id: string;
  code: string;
  full_name: string;
  full_name_ar: string;
  email: string | null;
  access_role: string | null;
  job_title: string | null;
  status: string;
  auth_user_id: string | null;
  mgmt_level: string | null;
  profile_photo: string | null;
  intro_text: string | null;
};

type FormState = {
  full_name_ar: string;
  full_name: string;
  email: string;
  password: string;
  access_role: string;
  job_title: string;
  mgmt_level: string;
  profile_photo: string;
  intro_text: string;
};

const EMPTY_FORM: FormState = {
  full_name_ar: "",
  full_name: "",
  email: "",
  password: "",
  access_role: "operating_company",
  job_title: "",
  mgmt_level: "ops",
  profile_photo: "",
  intro_text: "",
};

const ROLES = [
  { value: "top_management",    label: "الإدارة العليا" },
  { value: "site_manager",      label: "مدير الموقع" },
  { value: "operating_company", label: "شركة التشغيل" },
];

const MGMT_LEVELS = [
  { value: "ops", label: "تشغيلي (اعتماد وتحكم كامل)" },
  { value: "fm",  label: "مدير الإدارة FM (رؤية + استفسار)" },
  { value: "ceo", label: "الرئيس التنفيذي CEO (رؤية + استفسار)" },
];
function mgmtLevelLabel(level: string | null) {
  if (!level || level === "ops") return null;
  return level === "fm" ? "FM" : level === "ceo" ? "CEO" : null;
}

const TAB_LABELS: Record<string, string> = {
  top_management: "الإدارة العليا",
  site_manager: "مديري المواقع",
  operating_company: "شركة التشغيل",
};

function roleLabel(role: string | null) {
  return ROLES.find((r) => r.value === role)?.label ?? role ?? "—";
}

function roleBadgeClass(role: string | null) {
  switch (role) {
    case "top_management":    return "bg-brand-100 text-brand-700";
    case "site_manager":      return "bg-blue-100 text-blue-700";
    case "operating_company": return "bg-emerald-100 text-emerald-700";
    default:                  return "bg-gray-100 text-gray-500";
  }
}

export default function TeamPage() {
  const supabase = createClient();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [activeRoleTab, setActiveRoleTab] = useState<string>("top_management");

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [archiving, setArchiving] = useState<UserRow | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("users")
      .select("id, code, full_name, full_name_ar, email, access_role, job_title, status, auth_user_id, mgmt_level, profile_photo, intro_text")
      .order("code");
    setUsers((data as UserRow[]) ?? []);
    setLoading(false);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const visible = users.filter((u) => (showArchived || u.status === "active") && u.access_role === activeRoleTab);

  function openAdd() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, access_role: activeRoleTab });
    setFormError("");
    setShowPassword(false);
    setModal(true);
  }

  function openEdit(u: UserRow) {
    setEditing(u);
    setForm({
      full_name_ar: u.full_name_ar ?? "",
      full_name: u.full_name ?? "",
      email: u.email ?? "",
      password: "",
      access_role: u.access_role ?? "operating_company",
      job_title: u.job_title ?? "",
      mgmt_level: u.mgmt_level ?? "ops",
      profile_photo: u.profile_photo ?? "",
      intro_text: u.intro_text ?? "",
    });
    setFormError("");
    setShowPassword(false);
    setModal(true);
  }

  function closeModal() {
    if (saving) return;
    setModal(false);
    setEditing(null);
  }

  function field(key: keyof FormState, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    const compressed = await compressImage(file, 800, 0.85);
    const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
    const { error: upErr } = await supabase.storage.from("profile-photos").upload(path, compressed);
    if (!upErr) {
      const { data } = supabase.storage.from("profile-photos").getPublicUrl(path);
      field("profile_photo", data.publicUrl);
    }
    setUploadingPhoto(false);
  }

  async function save() {
    setFormError("");
    if (!form.full_name_ar.trim()) { setFormError("الاسم بالعربية مطلوب"); return; }
    if (!form.full_name.trim())    { setFormError("الاسم بالإنجليزية مطلوب"); return; }
    if (!form.email.trim())        { setFormError("البريد الإلكتروني مطلوب"); return; }
    if (!editing && !form.password.trim()) { setFormError("كلمة المرور مطلوبة"); return; }
    if (editing && !editing.auth_user_id && !form.password.trim()) {
      setFormError("هذا العضو مفيش حساب دخول — لازم تحط كلمة مرور عشان يقدر يدخل");
      return;
    }

    setSaving(true);

    if (editing) {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editing.id,
          full_name_ar: form.full_name_ar.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          access_role: form.access_role,
          job_title: form.job_title.trim() || null,
          mgmt_level: form.access_role === "top_management" ? form.mgmt_level : null,
          profile_photo: form.access_role === "top_management" ? (form.profile_photo.trim() || null) : undefined,
          intro_text: form.access_role === "top_management" ? (form.intro_text.trim() || null) : undefined,
          ...(form.password.trim() ? { password: form.password.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) { setFormError(json.error ?? "حدث خطأ"); setSaving(false); return; }
    } else {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name_ar: form.full_name_ar.trim(),
          full_name: form.full_name.trim(),
          email: form.email.trim(),
          password: form.password,
          access_role: form.access_role,
          job_title: form.job_title.trim() || null,
          mgmt_level: form.access_role === "top_management" ? form.mgmt_level : null,
          profile_photo: form.access_role === "top_management" ? (form.profile_photo.trim() || null) : undefined,
          intro_text: form.access_role === "top_management" ? (form.intro_text.trim() || null) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) { setFormError(json.error ?? "حدث خطأ"); setSaving(false); return; }
    }

    await loadUsers();
    setSaving(false);
    closeModal();
  }

  async function confirmArchive(u: UserRow) {
    setArchiving(null);
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, status: "archived" }),
    });
    if (res.ok) await loadUsers();
  }

  return (
    <div dir="rtl" className="px-4 pt-6 pb-24 max-w-2xl mx-auto">

      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">الفريق</h1>
          <p className="text-xs text-gray-400 mt-0.5">إدارة مستخدمي النظام</p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-1.5 bg-brand-700 hover:bg-brand-900 text-white text-sm font-medium px-4 py-2 rounded-xl transition-colors"
        >
          <span className="text-base leading-none">+</span>
          إضافة عضو
        </button>
      </div>

      <div className="flex gap-2 mb-4 overflow-x-auto">
        {ROLES.map((r) => {
          const count = users.filter((u) => u.access_role === r.value && (showArchived || u.status === "active")).length;
          return (
            <button
              key={r.value}
              onClick={() => setActiveRoleTab(r.value)}
              className={`text-xs whitespace-nowrap px-3.5 py-2 rounded-xl font-medium transition-colors border ${
                activeRoleTab === r.value
                  ? "bg-brand-700 text-white border-brand-700"
                  : "bg-white text-gray-600 border-gray-200 hover:border-brand-300"
              }`}
            >
              {TAB_LABELS[r.value] ?? r.label} <span className="opacity-70">({count})</span>
            </button>
          );
        })}
      </div>

      <button
        onClick={() => setShowArchived((v) => !v)}
        className={`text-xs mb-4 px-3 py-1.5 rounded-lg border transition-colors ${
          showArchived
            ? "bg-gray-100 border-gray-300 text-gray-600"
            : "border-gray-200 text-gray-400 hover:text-gray-600"
        }`}
      >
        {showArchived ? "إخفاء المؤرشفين" : "إظهار المؤرشفين"}
      </button>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 h-20 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Users size={32} className="mx-auto mb-2 text-brand-200" />
          <p className="text-sm">لا يوجد أعضاء</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((u) => (
            <div
              key={u.id}
              className={`bg-white rounded-2xl border px-4 py-3.5 flex items-center gap-3 ${
                u.status === "archived" ? "border-gray-100 opacity-60" : "border-gray-100 shadow-sm"
              }`}
            >
              <div className="w-10 h-10 rounded-full bg-brand-100 flex items-center justify-center shrink-0">
                <span className="text-brand-700 font-bold text-sm">
                  {u.full_name_ar?.[0] ?? u.full_name?.[0] ?? "؟"}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 text-sm truncate">{u.full_name_ar}</p>
                {u.job_title && (
                  <p className="text-xs text-gray-500 truncate">{u.job_title}</p>
                )}
                <p className="text-xs text-gray-400 truncate">{u.email}</p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] font-mono text-gray-400">{u.code}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${roleBadgeClass(u.access_role)}`}>
                    {roleLabel(u.access_role)}
                  </span>
                  {mgmtLevelLabel(u.mgmt_level) && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700">
                      {mgmtLevelLabel(u.mgmt_level)}
                    </span>
                  )}
                  {!u.auth_user_id && u.status === "active" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-50 text-red-500 font-medium">
                      بدون حساب دخول
                    </span>
                  )}
                  {u.status === "archived" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-400">
                      مؤرشف
                    </span>
                  )}
                </div>
              </div>

              {u.status === "active" && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => openEdit(u)}
                    className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-brand-50 text-brand-700 transition-colors"
                    title="تعديل"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => setArchiving(u)}
                    className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-red-50 text-red-400 transition-colors"
                    title="أرشفة"
                  >
                    <Archive size={15} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 px-4 pb-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden max-h-[88vh] sm:max-h-[90vh] flex flex-col">
            <div className="bg-brand-700 px-5 py-4 flex items-center justify-between shrink-0">
              <h2 className="text-white font-semibold text-sm">
                {editing ? "تعديل بيانات العضو" : "إضافة عضو جديد"}
              </h2>
              <button onClick={closeModal} className="text-brand-200 hover:text-white"><X size={20} /></button>
            </div>

            <div className="px-5 py-5 space-y-4 flex-1 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                  الاسم بالعربية <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.full_name_ar}
                  onChange={(e) => field("full_name_ar", e.target.value)}
                  placeholder="محمد أحمد"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                  الاسم بالإنجليزية <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={form.full_name}
                  onChange={(e) => field("full_name", e.target.value)}
                  placeholder="Mohamed Ahmed"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                  البريد الإلكتروني <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => field("email", e.target.value)}
                  placeholder="user@eltizam.com"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                />
              </div>

              {(!editing || !editing.auth_user_id) && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                    كلمة المرور <span className="text-red-500">*</span>
                    {editing && !editing.auth_user_id && (
                      <span className="text-red-500 font-normal"> — هذا العضو بدون حساب دخول حالياً</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      dir="ltr"
                      value={form.password}
                      onChange={(e) => field("password", e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 pl-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"
                    >
                      {showPassword ? "إخفاء" : "إظهار"}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">الدور</label>
                <select
                  value={form.access_role}
                  onChange={(e) => field("access_role", e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white"
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>

              {form.access_role === "top_management" && (
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">المستوى الإداري</label>
                  <select
                    value={form.mgmt_level}
                    onChange={(e) => field("mgmt_level", e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 bg-white"
                  >
                    {MGMT_LEVELS.map((l) => (
                      <option key={l.value} value={l.value}>{l.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {form.access_role === "top_management" && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">صورة صفحة الترحيب</label>
                    <div className="flex items-center gap-3">
                      <label className="relative w-14 h-14 rounded-full cursor-pointer shrink-0 group">
                        {form.profile_photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={form.profile_photo} alt="" className="w-14 h-14 rounded-full object-cover" />
                        ) : (
                          <span className="w-14 h-14 rounded-full bg-brand-sky-soft flex items-center justify-center text-brand-sky-dark font-bold">؟</span>
                        )}
                        <span className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          {uploadingPhoto ? <Loader2 size={16} className="text-white animate-spin" /> : <Camera size={16} className="text-white" />}
                        </span>
                        <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                      </label>
                      <p className="text-[11px] text-gray-400 flex-1">دوس على الدايرة عشان ترفع أو تغيّر الصورة</p>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">النبذة التعريفية</label>
                    <textarea
                      dir="rtl"
                      value={form.intro_text}
                      onChange={(e) => field("intro_text", e.target.value)}
                      rows={3}
                      placeholder="نبذة عن الشخص ودوره — هتظهر في صفحة الترحيب بتاعته"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand-300"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">المسمى الوظيفي</label>
                <input
                  type="text"
                  dir="rtl"
                  value={form.job_title}
                  onChange={(e) => field("job_title", e.target.value)}
                  placeholder="مدير عمليات أمنية"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
                />
              </div>

              {formError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-600">
                  {formError}
                </div>
              )}
            </div>

            <div className="flex gap-2 px-5 py-3 border-t border-gray-100 bg-white shrink-0">
              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="إلغاء"
                className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all disabled:opacity-50 shrink-0"
              >
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex-1 bg-brand-700 hover:bg-brand-900 text-white rounded-xl py-2.5 text-sm font-semibold transition-colors disabled:opacity-60"
              >
                {saving ? "جارٍ الحفظ…" : editing ? "حفظ التعديلات" : "إضافة"}
              </button>
            </div>
          </div>
        </div>
      )}

      {archiving && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-6">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm text-center">
            <Archive size={32} className="mx-auto mb-3 text-gray-300" />
            <p className="font-bold text-gray-800 mb-1">أرشفة العضو</p>
            <p className="text-sm text-gray-500 mb-5">
              سيتم أرشفة <strong>{archiving.full_name_ar}</strong>. يمكن إلغاء الأرشفة لاحقاً.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setArchiving(null)}
                aria-label="إلغاء"
                className="w-10 h-10 rounded-full bg-red-500 flex items-center justify-center hover:bg-red-600 active:scale-90 transition-all shrink-0"
              >
                <X size={16} className="text-white" strokeWidth={2.5} />
              </button>
              <button
                onClick={() => confirmArchive(archiving)}
                className="flex-1 bg-red-500 hover:bg-red-400 text-white rounded-xl py-2.5 text-sm font-semibold transition-colors"
              >
                أرشفة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
