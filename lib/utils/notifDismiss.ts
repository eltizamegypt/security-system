import { createClient } from "@/lib/supabase/client";

const FEED_CLEAR_KEY = "feed:*";

export async function fetchDismissed(): Promise<{ keys: string[]; feedClearedAt: string | null }> {
  const { data } = await createClient().from("notification_dismissals")
    .select("item_key, dismissed_at").order("dismissed_at", { ascending: false }).limit(1000);
  const rows = (data ?? []) as { item_key: string; dismissed_at: string }[];
  return {
    keys: rows.map((r) => r.item_key),
    feedClearedAt: rows.find((r) => r.item_key === FEED_CLEAR_KEY)?.dismissed_at ?? null,
  };
}

export async function saveDismissed(keys: string[]): Promise<boolean> {
  if (keys.length === 0) return true;
  const { error } = await createClient().from("notification_dismissals")
    .upsert(keys.map((item_key) => ({ item_key })), { onConflict: "auth_user_id,item_key", ignoreDuplicates: true });
  return !error;
}
