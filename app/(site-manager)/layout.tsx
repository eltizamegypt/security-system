import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ScreenGuard from "@/components/access/ScreenGuard";
import SiteManagerNav from "@/components/nav/SiteManagerNav";
import { roleOf } from "@/lib/auth/role";

export default async function SiteManagerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || roleOf(user) !== "site_manager") redirect("/login");

  return (
    <div className="min-h-screen flex flex-col bg-gray-200">
      <SiteManagerNav user={user} />
      <main className="flex-1 pb-20">
        <div className="max-w-2xl mx-auto w-full"><ScreenGuard home="/site-manager/dashboard">{children}</ScreenGuard></div>
      </main>
    </div>
  );
}
