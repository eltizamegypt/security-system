"use client";

import { useState,useEffect,useCallback } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2,Lock,ChevronDown } from "lucide-react";
import {
CAPABILITY_CATALOG,
ALL_CAPABILITY_KEYS,
fetchUserCapabilityRows,
scopeFor,
setCapabilityScope,
type CapScope,
} from "@/lib/utils/capabilities";

type UserRow = { id: string; name: string; role: string };
type SiteRow = { id: string; name: string };
type Row = { key: string; siteId: string | null };

const SCOPES: { value: CapScope; label: string }[] = [
  { value: "off", label: "مقفول" },
  { value: "sites", label: "مواقع محددة" },
  { value: "global", label: "كل المواقع" },
];

const ROLE_AR: Record<string, string> = {
  operating_company: "شركة تشغيل",
  site_manager: "مدير موقع",
  top_management: "إدارة عليا",
  developer: "مطوّر",
};

export default function PermissionsPage() {
  const supabase = createClient();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [userId, setUserId] = useState("");
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [meId, setMeId] = useState<string | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const { data: me } = await supabase.from("users").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      setMeId(me?.id ?? null);
      const { data } = await supabase
        .from("users")
        .select("id, full_name_ar, full_name, access_role")
        .eq("status", "active")
        .in("access_role", ["operating_company", "site_manager", "top_management"])
        .order("full_name_ar");
      setUsers((data ?? []).map((u) => ({
        id: u.id as string,
        name: (u.full_name_ar as string) || (u.full_name as string),
        role: u.access_role as string,
      })));
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadUser = useCallback(async (uid: string) => {
    if (!uid) { setSites([]); setRows([]); return; }
    setLoading(true);
    setErr("");
    const { data: asg } = await supabase
      .from("user_site_assignments")
      .select("site_id, sites(id, name_ar)")
      .eq("user_id", uid)
      .eq("status", "active");
    type AR = { site_id: string; sites: { id: string; name_ar: string } | null };
    setSites(((asg ?? []) as unknown as AR[]).filter((a) => a.sites).map((a) => ({ id: a.sites!.id, name: a.sites!.name_ar })));
    setRows(await fetchUserCapabilityRows(supabase, uid));
    setLoading(false);
  }, [supabase]);

  useEffect(() => { loadUser(userId); }, [userId, loadUser]);

  async function apply(key: string, scope: CapScope, siteIds: string[]) {
    setBusy(key);
    setErr("");
    setRows((prev) => {
      const rest = prev.filter((r) => r.key !== key);
      if (scope === "global") return [...rest, { key, siteId: null }];
      if (scope === "sites") return [...rest, ...siteIds.map((s) => ({ key, siteId: s }))];
      return rest;
    });
    const { error } = await setCapabilityScope(supabase, userId, key, scope, siteIds, meId ?? undefined);
    if (error) { setErr(error); await loadUser(userId); }
    setBusy(null);
  }

  function toggleSite(key: string, current: string[], siteId: string) {
    const next = current.includes(siteId) ? current.filter((s) => s !== siteId) : [...current, siteId];
    apply(key, "sites", next);
  }

  async function bulkAll(scope: CapScope) {
    if (!userId) return;
    setBusy("__bulk__");
    for (const key of ALL_CAPABILITY_KEYS) {
      await setCapabilityScope(supabase, userId, key, scope, scope === "sites" ? sites.map((s) => s.id) : [], meId ?? undefined);
    }
    await loadUser(userId);
    setBusy(null);
  }

  const selectedUser = users.find((u) => u.id === userId);

  return (
    <div dir="rtl">
      <h1 className="text-lg font-bold text-brand-900 mb-1">الصلاحيات</h1>
      <p className="text-[12px] text-gray-500 mb-4">اختار مستخدم واضبط قدراته.</p>

      <div className="relative mb-4">
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="w-full appearance-none border border-brand-100 rounded-xl pr-3 pl-9 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-300"
        >
          <option value="">— اختار مستخدم —</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name} ({ROLE_AR[u.role] ?? u.role})</option>
          ))}
        </select>
        <ChevronDown size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      </div>

      {err && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-3">{err}</p>}

      {!userId ? null : loading ? (
        <div className="flex justify-center py-10"><Loader2 className="animate-spin text-gray-400" /></div>
      ) : (
        <>
          <div className="flex items-center gap-2 mb-4 bg-white border border-gray-100 rounded-xl px-3 py-2">
            <span className="text-[11px] text-gray-500 flex-1">
              {selectedUser?.name} · {sites.length} موقع معيّن
            </span>
            <button
              disabled={busy === "__bulk__"}
              onClick={() => bulkAll("global")}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-600 text-white disabled:opacity-50"
            >
              فعّل الكل (كل المواقع)
            </button>
            <button
              disabled={busy === "__bulk__"}
              onClick={() => bulkAll("off")}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-gray-100 text-gray-600 disabled:opacity-50"
            >
              اقفل الكل
            </button>
          </div>

          {CAPABILITY_CATALOG.map((g) => (
            <div key={g.module} className="mb-5">
              <p className="text-xs font-bold text-gray-500 mb-2">▸ {g.label}</p>
              <div className="space-y-2">
                {g.caps.map((c) => {
                  const { scope, siteIds } = scopeFor(rows, c.key);
                  return (
                    <div
                      key={c.key}
                      className={`px-3 py-2.5 rounded-xl border ${
                        scope === "off" ? "bg-white border-gray-200" : "bg-emerald-50 border-emerald-200"
                      } ${busy === c.key ? "opacity-50 pointer-events-none" : ""}`}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[13px] text-gray-800 flex-1">{c.label}</span>
                        {c.protected && (
                          <span title="فعل محمي — مطبّق في سياسات قاعدة البيانات كمان"
                            className="flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                            <Lock size={10} /> DB
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        {SCOPES.map((s) => (
                          <button
                            key={s.value}
                            onClick={() => scope !== s.value && apply(c.key, s.value, s.value === "sites" ? sites.map((x) => x.id) : [])}
                            className={`flex-1 text-[11px] font-bold py-1.5 rounded-lg transition-colors ${
                              scope === s.value ? "bg-brand-900 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                      {scope === "sites" && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {sites.length === 0 && (
                            <span className="text-[10px] text-gray-400">مفيش مواقع معيّنة لهذا المستخدم</span>
                          )}
                          {sites.map((s) => {
                            const on = siteIds.includes(s.id);
                            return (
                              <button
                                key={s.id}
                                onClick={() => toggleSite(c.key, siteIds, s.id)}
                                className={`text-[10.5px] px-2 py-1 rounded-full border transition-colors ${
                                  on ? "bg-brand-900 text-white border-brand-900" : "bg-white text-gray-500 border-gray-200"
                                }`}
                              >
                                {on ? "✓ " : ""}{s.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
