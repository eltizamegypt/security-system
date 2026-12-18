import { createClient } from "@supabase/supabase-js";
import { NextRequest,NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { generateCode } from "@/lib/utils/generateCode";
import { roleOf } from "@/lib/auth/role";

function adminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function verifyTopManagement() {
  const supabase = createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const role = roleOf(user);
  if (role !== "top_management" && role !== "developer") return null;
  return user;
}

async function syncUserRoles(admin: ReturnType<typeof adminClient>, userId: string, codes: string[]) {
  const uniq = Array.from(new Set(codes.filter(Boolean)));
  const { data: refs } = await admin
    .from("ref_access_roles")
    .select("id, code")
    .in("code", uniq);
  const ids = (refs ?? []).map((r) => r.id as string);
  if (ids.length === 0) return;

  await admin.from("user_roles").delete().eq("user_id", userId);
  await admin.from("user_roles").insert(ids.map((access_role_id) => ({ user_id: userId, access_role_id })));
}

function rolesFor(accessRole: string): string[] {
  const out = [accessRole];
  if (accessRole === "developer") out.push("top_management");
  return out;
}

function metadataFor(accessRole: string): Record<string, unknown> {
  return { role: accessRole };
}

export async function POST(req: NextRequest) {
  try {
    if (!(await verifyTopManagement())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { email, password, full_name, full_name_ar, access_role, job_title, mgmt_level, profile_photo, intro_text } = await req.json();

    if (!email || !password || !full_name || !full_name_ar || !access_role) {
      return NextResponse.json({ error: "All fields are required" }, { status: 400 });
    }

    const admin = adminClient();

    const { data: authData, error: authError } = await admin.auth.admin.createUser({
      email,
      password,
      user_metadata: metadataFor(access_role),
      app_metadata: metadataFor(access_role),
      email_confirm: true,
    });

    if (authError || !authData.user) {
      return NextResponse.json({ error: authError?.message ?? "Failed to create auth user" }, { status: 400 });
    }

    const code = await generateCode(admin, "users", "USR");

    const { data: row, error: insertErr } = await admin
      .from("users")
      .insert({
        code, auth_user_id: authData.user.id, full_name, full_name_ar, email, access_role,
        job_title: job_title ?? null,
        mgmt_level: access_role === "top_management" ? (mgmt_level ?? "ops") : null,
        profile_photo: access_role === "top_management" ? (profile_photo ?? null) : null,
        intro_text: access_role === "top_management" ? (intro_text ?? null) : null,
        status: "active",
      })
      .select()
      .single();

    if (insertErr) {
      await admin.auth.admin.deleteUser(authData.user.id);
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    await syncUserRoles(admin, row.id, rolesFor(access_role));

    return NextResponse.json({ user: row });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    if (!(await verifyTopManagement())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id, full_name, full_name_ar, email, access_role, job_title, mgmt_level, profile_photo, intro_text, status, password } = await req.json();
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const admin = adminClient();

    const { data: cur } = await admin
      .from("users").select("auth_user_id, email, access_role").eq("id", id).single();

    const effRole  = (access_role ?? cur?.access_role ?? "operating_company") as string;
    const roleChanged = access_role !== undefined;

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (full_name    !== undefined) updates.full_name    = full_name;
    if (full_name_ar !== undefined) updates.full_name_ar = full_name_ar;
    if (email        !== undefined) updates.email        = email;
    if (access_role  !== undefined) updates.access_role  = access_role;
    if (job_title    !== undefined) updates.job_title    = job_title;
    if (mgmt_level   !== undefined) updates.mgmt_level   = mgmt_level;
    if (profile_photo !== undefined) updates.profile_photo = profile_photo;
    if (intro_text   !== undefined) updates.intro_text   = intro_text;
    if (status       !== undefined) updates.status       = status;

    const { error: updateErr } = await admin.from("users").update(updates).eq("id", id);
    if (updateErr) return NextResponse.json({ error: updateErr.message }, { status: 400 });

    const userRow = cur;

    if (!userRow?.auth_user_id) {
      if (password) {
        const finalEmail = email ?? userRow?.email;
        if (!finalEmail) return NextResponse.json({ error: "البريد الإلكتروني مطلوب لإنشاء حساب الدخول" }, { status: 400 });

        const { data: authData, error: authError } = await admin.auth.admin.createUser({
          email: finalEmail,
          password,
          user_metadata: metadataFor(effRole),
          app_metadata: metadataFor(effRole),
          email_confirm: true,
        });
        if (authError || !authData.user) {
          return NextResponse.json({ error: authError?.message ?? "تعذر إنشاء حساب الدخول" }, { status: 400 });
        }

        await admin.from("users").update({ auth_user_id: authData.user.id }).eq("id", id);
        await syncUserRoles(admin, id, rolesFor(effRole));
      }
      return NextResponse.json({ success: true });
    }

    if (email !== undefined || roleChanged) {
      const authUpdates: Record<string, unknown> = {};
      if (roleChanged) { authUpdates.user_metadata = metadataFor(effRole); authUpdates.app_metadata = metadataFor(effRole); }
      if (email !== undefined) {
        const { data: authUserRes } = await admin.auth.admin.getUserById(userRow.auth_user_id);
        if (authUserRes?.user && authUserRes.user.email !== email) {
          authUpdates.email = email;
          authUpdates.email_confirm = true;
        }
      }
      if (Object.keys(authUpdates).length > 0) {
        await admin.auth.admin.updateUserById(userRow.auth_user_id, authUpdates);
      }
    }
    if (password) {
      await admin.auth.admin.updateUserById(userRow.auth_user_id, { password });
    }

    if (roleChanged) {
      await syncUserRoles(admin, id, rolesFor(effRole));
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
