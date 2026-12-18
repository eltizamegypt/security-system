"use client";

import { useCallback,useEffect,useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ImagePlus,Trash2 } from "lucide-react";
import { compressImage } from "@/lib/utils/image";
import { ErrorNote } from "./WizardBits";

type SitePhoto = { id: string; photo_url: string; display_order: number };

export default function PhotosPanel({ supabase, siteId, onChanged }: { supabase: SupabaseClient; siteId: string; onChanged: () => void }) {
  const [list, setList] = useState<SitePhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase.from("site_photos").select("id, photo_url, display_order").eq("site_id", siteId).order("display_order");
    setList((data as SitePhoto[]) ?? []);
    setLoading(false);
  }, [supabase, siteId]);
  useEffect(() => { load(); }, [load]);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setUploading(true); setError("");
    const { data: { user } } = await supabase.auth.getUser();
    const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
    let order = list.length;
    for (const file of files) {
      const compressed = await compressImage(file);
      const path = `sites/${siteId}/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const { error: upErr } = await supabase.storage.from("site-photos").upload(path, compressed, { contentType: compressed.type });
      if (upErr) { setError(upErr.message); continue; }
      const { data: pub } = supabase.storage.from("site-photos").getPublicUrl(path);
      await supabase.from("site_photos").insert({ site_id: siteId, photo_url: pub.publicUrl, display_order: order++, created_by: me?.id ?? null });
    }
    setUploading(false);
    await load(); onChanged();
  }
  async function remove(p: SitePhoto) {
    await supabase.from("site_photos").delete().eq("id", p.id);
    await load(); onChanged();
  }

  return (
    <div className="space-y-3">
      <ErrorNote text={error} />
      <label className="flex items-center justify-center gap-1.5 border-2 border-dashed border-gray-200 rounded-2xl py-3.5 text-sm font-bold text-gray-500 cursor-pointer hover:bg-gray-50">
        <ImagePlus size={17} /> {uploading ? "جاري الرفع..." : "ارفع صور"}
        <input type="file" accept="image/*" multiple className="hidden" onChange={upload} disabled={uploading} />
      </label>
      {loading ? <p className="text-center text-xs text-gray-400 py-3">جاري التحميل...</p> : list.length === 0 ? (
        <p className="text-xs text-gray-400 text-center">لا توجد صور بعد.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {list.map((p) => (
            <div key={p.id} className="relative rounded-xl overflow-hidden bg-gray-100 aspect-square">
              <img src={p.photo_url} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
              <button onClick={() => remove(p)} aria-label="حذف" className="absolute top-1 left-1 w-7 h-7 rounded-full bg-red-500 flex items-center justify-center active:scale-90"><Trash2 size={13} className="text-white" strokeWidth={2.5} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
