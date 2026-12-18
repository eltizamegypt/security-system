import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleOf } from "@/lib/auth/role";

export default async function Home() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const role = roleOf(user);
  switch (role) {
    case "opc":
      redirect("/opc/dashboard");
    case "site_manager":
      redirect("/site-manager/dashboard");
    case "top_management":
      redirect("/top-management/dashboard");
    case "developer":
      redirect("/developer/dashboard");
    default:
      redirect("/login");
  }
}
