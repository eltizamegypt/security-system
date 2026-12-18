import { createServerClient,type CookieOptions } from "@supabase/ssr";
import { NextResponse,type NextRequest } from "next/server";
import { roleOf } from "@/lib/auth/role";

const VALID_ROLES = new Set(["operating_company", "opc", "site_manager", "top_management", "developer"]);

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/login") || pathname.startsWith("/auth")) {
    if (user) {
      const role = roleOf(user);
      if (VALID_ROLES.has(role ?? "")) {
        return NextResponse.redirect(new URL(roleHomePath(role), request.url));
      }
    }
    return supabaseResponse;
  }

  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const role = roleOf(user);

  if (pathname.startsWith("/opc") && role !== "opc" && role !== "operating_company") {
    return NextResponse.redirect(new URL(roleHomePath(role), request.url));
  }
  if (pathname.startsWith("/site-manager") && role !== "site_manager") {
    return NextResponse.redirect(new URL(roleHomePath(role), request.url));
  }
  if (pathname.startsWith("/top-management") && role !== "top_management") {
    return NextResponse.redirect(new URL(roleHomePath(role), request.url));
  }
  if (pathname.startsWith("/developer") && role !== "developer") {
    return NextResponse.redirect(new URL(roleHomePath(role), request.url));
  }

  return supabaseResponse;
}

function roleHomePath(role: string | undefined): string {
  switch (role) {
    case "operating_company":
    case "opc":
      return "/opc/dashboard";
    case "site_manager":
      return "/site-manager/dashboard";
    case "top_management":
      return "/top-management/dashboard";
    case "developer":
      return "/developer/dashboard";
    default:
      return "/login";
  }
}
