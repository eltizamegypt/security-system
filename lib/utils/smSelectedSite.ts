"use client";

import { useEffect,useState } from "react";

const KEY = "eltizam:smSelectedSite";
const EVT = "eltizam:smSelectedSiteChange";

export function getSmSelectedSite(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

export function setSmSelectedSite(siteId: string) {
  try {
    localStorage.setItem(KEY, siteId);
    window.dispatchEvent(new CustomEvent(EVT, { detail: siteId }));
  } catch {  }
}

export function useSmSelectedSite(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    setId(getSmSelectedSite());
    const onEvt = (e: Event) => setId((e as CustomEvent<string>).detail ?? getSmSelectedSite());
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setId(e.newValue); };
    window.addEventListener(EVT, onEvt);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVT, onEvt); window.removeEventListener("storage", onStorage); };
  }, []);
  return id;
}
