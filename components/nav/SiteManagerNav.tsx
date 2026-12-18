import AppHeader from "@/components/nav/AppHeader";
import type { User } from "@supabase/supabase-js";

export default function SiteManagerNav({ user }: { user: User }) {
  return <AppHeader user={user} role="site_manager" />;
}
