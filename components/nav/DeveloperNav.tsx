import AppHeader from "@/components/nav/AppHeader";
import type { User } from "@supabase/supabase-js";

export default function DeveloperNav({ user }: { user: User }) {
  return <AppHeader user={user} role="developer" />;
}
