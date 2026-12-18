"use client";

import { useEffect,useState } from "react";
import { Camera,Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { compressImage } from "@/lib/utils/image";

export default function TmProfileEditor() {
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [intro, setIntro] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const { data } = await supabase
        .from("users")
        .select("id, profile_photo, intro_text")
        .eq("auth_user_id", user.id)
        .maybeSingle();
      if (data) {
        setUserId(data.id as string);
        setPhotoUrl((data.profile_photo as string | null) ?? null);
        setIntro((data.intro_text as string | null) ?? "");
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !userId) return;
    setUploading(true);
    const compressed = await compressImage(file, 800, 0.85);
    const path = `${userId}-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("profile-photos").upload(path, compressed, { upsert: true });
    if (!upErr) {
      const { data } = supabase.storage.from("profile-photos").getPublicUrl(path);
      await supabase.from("users").update({ profile_photo: data.publicUrl }).eq("id", userId);
      setPhotoUrl(data.publicUrl);
    }
    setUploading(false);
  }

  async function save() {
    if (!userId) return;
    setSaving(true);
    await supabase.from("users").update({ intro_text: intro.trim() || null }).eq("id", userId);
    setSaving(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }

  if (loading) return <p className="text-sm text-gray-400 text-center py-6">جارٍ التحميل...</p>;

  return (
    <div>
      <p className="text-xs text-gray-500 mb-4">دول بيظهروا في صفحة الترحيب بتاعتك — الصورة والنبذة إنت اللي بتحطهم.</p>

      <div className="flex flex-col items-center mb-5">
        <label className="relative w-20 h-20 rounded-full cursor-pointer group">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photoUrl} alt="" className="w-20 h-20 rounded-full object-cover" />
          ) : (
            <span className="w-20 h-20 rounded-full bg-brand-sky-soft flex items-center justify-center text-brand-sky-dark font-bold text-xl">؟</span>
          )}
          <span className="absolute inset-0 rounded-full bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            {uploading ? <Loader2 size={18} className="text-white animate-spin" /> : <Camera size={18} className="text-white" />}
          </span>
          <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploading} />
        </label>
        <p className="text-[11px] text-gray-400 mt-2">دوس على الصورة عشان تغيّرها</p>
      </div>

      <label className="block text-[11px] text-gray-500 mb-1.5">النبذة التعريفية</label>
      <textarea
        dir="rtl"
        value={intro}
        onChange={(e) => setIntro(e.target.value)}
        rows={4}
        placeholder="اكتب نبذة عنك وعن دورك في الشركة"
        className="w-full text-sm border border-gray-200 rounded-xl px-3 py-2.5 resize-none focus:outline-none focus:ring-2 focus:ring-brand-300"
      />

      <button
        onClick={save}
        disabled={saving}
        className="w-full mt-3 bg-brand-900 text-white text-sm font-bold py-2.5 rounded-xl disabled:opacity-50"
      >
        {saving ? "جارٍ الحفظ..." : savedNotice ? "✓ اتحفظ" : "حفظ"}
      </button>
    </div>
  );
}
