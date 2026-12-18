import { createClient } from "@/lib/supabase/client";

export type ShiftEdit = {
  attendance_id: string;
  lines?: { id: string | null; role_id?: string; present: number }[];
  equipment?: { id: string | null; equipment_type_id?: string; available: number; damaged?: boolean; note?: string | null }[];
};
export type EditResult = { shifts: number; changes: number; reviews_cleared: number };

export async function applyAttendanceEdits(edits: ShiftEdit[], reason: string): Promise<{ error: string | null; result: EditResult | null }> {
  const { data, error } = await createClient().rpc("attendance_apply_edits", { p_edits: edits, p_reason: reason });
  if (error) {
    const arabic = /[؀-ۿ]/.test(error.message);
    return { error: arabic ? error.message : "تعذّر حفظ التعديل، ولم يتغيّر شيء. أعد المحاولة.", result: null };
  }
  return { error: null, result: data as EditResult };
}
