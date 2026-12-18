import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DeveloperNav from "@/components/nav/DeveloperNav";
import BottomNav from "@/components/nav/BottomNav";
import { roleOf } from "@/lib/auth/role";

export default async function DeveloperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || roleOf(user) !== "developer") redirect("/login");

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <DeveloperNav user={user} />
      <main className="flex-1 pb-24">
        <div className="max-w-4xl mx-auto w-full">{children}</div>
      </main>
      <BottomNav role="developer" />
    </div>
  );
}
