import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import OpcNav from "@/components/nav/OpcNav";
import ScreenGuard from "@/components/access/ScreenGuard";
import ActiveOperatorProvider from "@/components/opc/ActiveOperatorProvider";
import { IMP_ACTIVE_COOKIE } from "@/lib/utils/impersonation";
import { roleOf } from "@/lib/auth/role";

export default async function OpcLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const role = roleOf(user);
  if (!user || (role !== "opc" && role !== "operating_company")) redirect("/login");

  const impersonating = !!cookies().get(IMP_ACTIVE_COOKIE);

  return (
    <ActiveOperatorProvider impersonating={impersonating}>
      <div className="min-h-screen flex flex-col bg-gray-200">
        <OpcNav user={user} />
        <main className="flex-1 pb-20">
          <div className="max-w-2xl mx-auto w-full"><ScreenGuard home="/opc/dashboard">{children}</ScreenGuard></div>
        </main>
      </div>
    </ActiveOperatorProvider>
  );
}
