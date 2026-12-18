"use client";

import { createClient } from "@/lib/supabase/client";

type State = { operatorId: string | null; operatorRole: string | null; keys: Set<string> | null; loading: boolean };

let state: State = { operatorId: null, operatorRole: null, keys: null, loading: false };
let pendingRole: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function getOperatorCapsState(): State {
  return state;
}

export function subscribeOperatorCaps(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

async function loadFor(id: string | null) {
  if (!id) {
    state = { operatorId: null, operatorRole: null, keys: null, loading: false };
    emit();
    return;
  }
  state = { operatorId: id, operatorRole: pendingRole, keys: null, loading: true };
  emit();
  const supabase = createClient();
  const { data, error } = await supabase.rpc("my_operator_caps", { p_operator: id });
  if (state.operatorId !== id) return;
  const arr = !error && Array.isArray(data) ? (data as string[]) : null;
  state = { operatorId: id, operatorRole: pendingRole, keys: arr ? new Set(arr) : null, loading: false };
  emit();
}

export function setActiveOperatorForCaps(id: string | null, role?: string | null) {
  pendingRole = role ?? null;
  if (state.operatorId === id) return;
  void loadFor(id);
}

export async function refreshOperatorCaps() {
  if (state.operatorId) await loadFor(state.operatorId);
}
