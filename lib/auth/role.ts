import type { User } from "@supabase/supabase-js";

export function roleOf(user: Pick<User, "app_metadata"> | null | undefined): string | undefined {
  const r = (user?.app_metadata as { role?: unknown } | undefined)?.role;
  return typeof r === "string" ? r : undefined;
}
