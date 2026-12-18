"use client";

import { useEffect,useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { fetchClientLogoForSite,type CardLogo } from "@/lib/utils/clientLogo";

const siteCache = new Map<string, Promise<CardLogo | null>>();

function siteLogo(siteId: string): Promise<CardLogo | null> {
  let p = siteCache.get(siteId);
  if (!p) {
    p = fetchClientLogoForSite(createClient(), siteId).catch(() => null);
    siteCache.set(siteId, p);
    void p.then((r) => { if (!r) siteCache.delete(siteId); });
  }
  return p;
}

export function useCardLogo(data: { siteId?: string | null; clientLogo?: string | null; clientLogoRatio?: number }) {
  const need = data.clientLogo === undefined ? data.siteId ?? null : null;
  const [got, setGot] = useState<{ siteId: string; logo: CardLogo | null } | null>(null);

  useEffect(() => {
    if (!need) return;
    let off = false;
    void siteLogo(need).then((logo) => { if (!off) setGot({ siteId: need, logo }); });
    return () => { off = true; };
  }, [need]);

  if (!need) return { logo: data.clientLogo ?? null, ratio: data.clientLogoRatio, pending: false };
  const hit = got?.siteId === need ? got : null;
  return { logo: hit?.logo?.dataUrl ?? null, ratio: hit?.logo?.ratio, pending: !hit };
}

export async function waitForCardLogo(el: HTMLElement): Promise<void> {
  const until = Date.now() + 4000;
  while (el.hasAttribute("data-logo-pending") && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 60));
  }
  await Promise.all(Array.from(el.querySelectorAll("img")).map((i) => i.decode().catch(() => {})));
}
