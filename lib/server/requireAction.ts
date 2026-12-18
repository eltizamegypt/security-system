import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function denyUnlessCan(supabase: SupabaseClient, key: string): Promise<NextResponse | null> {
  const { data, error } = await supabase.rpc("perm_can", { p_key: key });
  if (error || data !== true) {
    return NextResponse.json({ ok: false, configured: true, message: "غير مصرّح لك بهذا الإجراء" }, { status: 403 });
  }
  return null;
}
