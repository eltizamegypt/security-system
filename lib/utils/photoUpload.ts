import type { SupabaseClient } from "@supabase/supabase-js";
import { compressImage } from "./image";

export async function uploadEventPhotoResult(
  supabase: SupabaseClient,
  file: File
): Promise<{ url: string | null; error?: string }> {
  const compressed = await compressImage(file);
  if (compressed.type !== "image/jpeg" && /hei[cf]/i.test(`${file.type} ${file.name}`)) {
    return { url: null, error: "صيغة الصورة (HEIC) غير مدعومة — غيّر إعداد الكاميرا إلى JPEG أو التقط الصورة من التطبيق" };
  }
  const ext = compressed.type === "image/jpeg" ? "jpg" : (file.name.split(".").pop() || "jpg").toLowerCase();
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("daily-event-photos").upload(path, compressed, { contentType: compressed.type || undefined });
  if (error) {
    // eslint-disable-next-line no-console
    console.error("uploadEventPhoto failed:", error.message);
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return { url: null, error: offline ? "لا يوجد اتصال بالإنترنت" : "تعذّر رفع الصورة — تأكد من الاتصال وأعد المحاولة" };
  }
  return { url: supabase.storage.from("daily-event-photos").getPublicUrl(path).data.publicUrl };
}
