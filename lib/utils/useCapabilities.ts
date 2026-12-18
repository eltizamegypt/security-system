"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getOperatorCapsState,subscribeOperatorCaps,refreshOperatorCaps } from "@/lib/utils/operatorCaps";

type CapRow = { key: string; siteId: string | null };

let cache: CapRow[] | null = null;
let inflight: Promise<CapRow[]> | null = null;
const listeners = new Set<(rows: CapRow[]) => void>();

function load(): Promise<CapRow[]> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = (async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return (cache = []);
    const { data: me } = await supabase
      .from("users")
      .select("id")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (!me) return (cache = []);
    const { data } = await supabase
      .from("user_capabilities")
      .select("capability_key, site_id")
      .eq("user_id", me.id)
      .eq("enabled", true);
    cache = (data ?? []).map((r) => ({
      key: r.capability_key as string,
      siteId: (r.site_id as string | null) ?? null,
    }));
    return cache;
  })();
  return inflight;
}

export async function refreshCapabilities(): Promise<void> {
  cache = null;
  inflight = null;
  const rows = await load();
  listeners.forEach((l) => l([...rows]));
  await refreshOperatorCaps();
}

function rowsHave(rows: CapRow[], key: string, siteId?: string | null): boolean {
  return rows.some(
    (r) => r.key === key && (r.siteId === null || !siteId || r.siteId === siteId)
  );
}

export function useCapabilities(): {
  has: (key: string, siteId?: string | null) => boolean;
  ready: boolean;
} {
  const [rows, setRows] = useState<CapRow[]>(() => cache ?? []);
  const [ready, setReady] = useState<boolean>(() => cache != null);
  const [op, setOp] = useState(() => getOperatorCapsState());
  useEffect(() => {
    let alive = true;
    load().then((r) => {
      if (alive) {
        setRows([...r]);
        setReady(true);
      }
    });
    const onChange = (r: CapRow[]) => { if (alive) setRows(r); };
    listeners.add(onChange);
    const unsubOp = subscribeOperatorCaps(() => { if (alive) setOp({ ...getOperatorCapsState() }); });
    setOp({ ...getOperatorCapsState() });
    return () => {
      alive = false;
      listeners.delete(onChange);
      unsubOp();
    };
  }, []);
  return {
    has: (key, siteId) =>
      rowsHave(rows, key, siteId) && (op.keys === null || op.keys.has(key)),
    ready: ready && !op.loading,
  };
}

export function useCapability(key: string): boolean {
  const { has } = useCapabilities();
  return has(key);
}
