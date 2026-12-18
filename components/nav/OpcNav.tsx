import AppHeader from "@/components/nav/AppHeader";
import type { User } from "@supabase/supabase-js";

export default function OpcNav({ user }: { user: User }) {
  return <AppHeader user={user} role="opc" />;
}
