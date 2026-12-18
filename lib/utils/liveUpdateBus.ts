export type LiveUpdateKind = "updated" | "reconnected";
export type LiveUpdateMsg = { id: number; kind: LiveUpdateKind } | null;

let current: LiveUpdateMsg = null;
let seq = 0;
let clearTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const SHOW_MS = 2600;

export function announceLiveUpdate(kind: LiveUpdateKind) {
  if (current?.kind === "reconnected" && kind === "updated") return;
  current = { id: ++seq, kind };
  listeners.forEach((l) => l());
  if (clearTimer) clearTimeout(clearTimer);
  const mine = current.id;
  clearTimer = setTimeout(() => {
    if (current?.id === mine) { current = null; listeners.forEach((l) => l()); }
  }, SHOW_MS);
}

export function subscribeLiveUpdate(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

export function getLiveUpdate(): LiveUpdateMsg {
  return current;
}
