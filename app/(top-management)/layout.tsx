import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ScreenGuard from "@/components/access/ScreenGuard";
import TopManagementNav from "@/components/nav/TopManagementNav";
import BottomNavV2 from "@/components/nav/BottomNavV2";
import { roleOf } from "@/lib/auth/role";

export default async function TopManagementLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || roleOf(user) !== "top_management") redirect("/login");

  const { data: meRow } = await supabase
    .from("users")
    .select("mgmt_level")
    .eq("auth_user_id", user.id)
    .maybeSingle();
  const mgmtLevel = (meRow?.mgmt_level as "ops" | "fm" | "ceo" | null) ?? "ops";

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <TopManagementNav user={user} mgmtLevel={mgmtLevel} />
      <main className="flex-1 pb-24">
        <div className="max-w-4xl mx-auto w-full h-full"><ScreenGuard home="/top-management/dashboard">{children}</ScreenGuard></div>
      </main>
      {mgmtLevel === "ceo" && <BottomNavV2 role="top_management" mgmtLevel={mgmtLevel} />}
    </div>
  );
}
