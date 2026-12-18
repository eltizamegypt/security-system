import type { SupabaseClient } from "@supabase/supabase-js";

export async function uploadContractAttachment(
  supabase: SupabaseClient,
  lcId: string,
  file: File
): Promise<{ url: string | null; error: string | null }> {
  const isImage = file.type.startsWith("image/");
  const toUpload = isImage ? await (await import("./image")).compressImage(file) : file;
  const ext = isImage ? "jpg" : (file.name.split(".").pop() || "pdf");
  const path = `${lcId}-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage.from("contract-attachments").upload(path, toUpload);
  if (upErr) return { url: null, error: upErr.message || "تعذّر رفع الملف" };
  const { data } = supabase.storage.from("contract-attachments").getPublicUrl(path);
  const { error } = await supabase.from("logical_contracts")
    .update({ attachment_url: data.publicUrl, updated_at: new Date().toISOString() }).eq("id", lcId);
  if (error) return { url: null, error: error.message || "تعذّر حفظ الملف" };
  return { url: data.publicUrl, error: null };
}
