"use client";

import { useEffect,useRef } from "react";
import type { RealtimeChannel,RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { announceLiveUpdate } from "@/lib/utils/liveUpdateBus";

export type LiveTable =
  | string
  | { table: string; event?: "*" | "INSERT" | "UPDATE" | "DELETE"; filter?: string };

type Payload = RealtimePostgresChangesPayload<Record<string, unknown>>;
export type LiveRefreshReason = "change" | "resume" | "reconnect";

export type UseLiveRefreshOptions = {
  name: string;
  tables: LiveTable[];
  onRefresh: (reason: LiveRefreshReason) => void | Promise<unknown>;
  accept?: (table: string, payload: Payload) => boolean;
  debounceMs?: number;
  silent?: boolean;
  enabled?: boolean;
};

const OWNER_KEYS = ["updated_by", "created_by", "recorded_by", "reported_by", "author_id", "last_message_by", "operator_id", "submitted_by", "reviewed_by"];
let myUserId: string | null = null;
let myUserIdLoading = false;
function ensureMyUserId() {
  if (myUserId || myUserIdLoading || typeof window === "undefined") return;
  myUserIdLoading = true;
  const supabase = createClient();
  supabase.auth.getUser().then(async ({ data: { user } }) => {
    if (!user) return;
    const { data } = await supabase.from("users").select("id").eq("auth_user_id", user.id).maybeSingle();
    if (data?.id) myUserId = data.id as string;
  }).finally(() => { myUserIdLoading = false; });
}
let lastInteractionAt = 0;
let interactionListening = false;
function listenInteractions() {
  if (interactionListening || typeof window === "undefined") return;
  interactionListening = true;
  const mark = () => { lastInteractionAt = Date.now(); };
  window.addEventListener("pointerdown", mark, { capture: true, passive: true });
  window.addEventListener("keydown", mark, { capture: true, passive: true });
}
const OWN_ACTION_WINDOW_MS = 3000;

function isOwnChange(payload: Payload): boolean {
  if (Date.now() - lastInteractionAt < OWN_ACTION_WINDOW_MS) return true;
  if (!myUserId) return false;
  const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as Record<string, unknown> | undefined;
  if (!row) return false;
  return OWNER_KEYS.some((k) => row[k] === myUserId);
}

const RESUME_MIN_GAP_MS = 4000;
const MIN_AWAY_MS = 20000;
const MAX_BACKOFF_MS = 30000;

export function useLiveRefresh(options: UseLiveRefreshOptions) {
  const optsRef = useRef(options);
  optsRef.current = options;
  const enabled = options.enabled ?? true;
  const tablesKey = JSON.stringify(options.tables);

  useEffect(() => {
    if (!enabled) return;
    ensureMyUserId();
    listenInteractions();
    const supabase = createClient();
    const tables = JSON.parse(tablesKey) as LiveTable[];
    const chanId = `live:${optsRef.current.name}:${Math.random().toString(36).slice(2, 8)}`;

    let channel: RealtimeChannel | null = null;
    let disposed = false;
    let wasDown = false;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = 2000;
    let pendingAnnounce = false;
    let lastResumeAt = 0;

    const visible = () => typeof document === "undefined" || document.visibilityState === "visible";

    const runRefresh = async (reason: LiveRefreshReason, announce: "updated" | "reconnected" | null) => {
      try { await optsRef.current.onRefresh(reason); } catch {  }
      if (disposed || optsRef.current.silent || !announce || !visible()) return;
      announceLiveUpdate(announce);
    };

    const scheduleChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        const announce = pendingAnnounce ? "updated" : null;
        pendingAnnounce = false;
        void runRefresh("change", announce);
      }, optsRef.current.debounceMs ?? 800);
    };

    const onEvent = (table: string, payload: Payload) => {
      const accept = optsRef.current.accept;
      if (accept && !accept(table, payload)) return;
      if (!isOwnChange(payload)) pendingAnnounce = true;
      scheduleChange();
    };

    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (disposed) return;
        connect();
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      }, backoff);
    };

    const connect = () => {
      if (channel) { const old = channel; channel = null; void supabase.removeChannel(old); }
      let ch = supabase.channel(chanId);
      for (const t of tables) {
        const def = typeof t === "string" ? { table: t } : t;
        const cfg: { event: "*" | "INSERT" | "UPDATE" | "DELETE"; schema: string; table: string; filter?: string } =
          { event: def.event ?? "*", schema: "public", table: def.table };
        if ("filter" in def && def.filter) cfg.filter = def.filter;
        ch = ch.on("postgres_changes", cfg, (payload: Payload) => onEvent(def.table, payload));
      }
      channel = ch;
      ch.subscribe((status) => {
        if (disposed || ch !== channel) return;
        if (status === "SUBSCRIBED") {
          backoff = 2000;
          if (wasDown) { wasDown = false; void runRefresh("reconnect", "reconnected"); }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          wasDown = true;
          scheduleReconnect();
        }
      });
    };

    let hiddenAt = 0;
    const onResume = (awayMs: number) => {
      if (disposed || !visible()) return;
      const now = Date.now();
      const st = channel ? (channel.state as string) : "";
      const down = !channel || (st !== "joined" && st !== "joining");
      if (down) { wasDown = true; connect(); return; }
      if (awayMs < MIN_AWAY_MS || now - lastResumeAt < RESUME_MIN_GAP_MS) return;
      lastResumeAt = now;
      void runRefresh("resume", null);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") { hiddenAt = Date.now(); return; }
      onResume(hiddenAt ? Date.now() - hiddenAt : 0);
      hiddenAt = 0;
    };
    const onOnline = () => onResume(Infinity);
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) onResume(Infinity); };

    connect();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      disposed = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onPageShow);
      if (channel) { const c = channel; channel = null; void supabase.removeChannel(c); }
    };
  }, [enabled, tablesKey]);
}
