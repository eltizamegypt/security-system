"use client";

import { useEffect,useState } from "react";
import PartnerStripView from "./PartnerStripView";
import { buildPartnerGroups,visibleGroups,type StripData } from "@/lib/utils/partnerStrip";
import { loadPartnerStrip } from "@/lib/utils/partnerStripData";

export default function PartnerStrip({ theme }: { theme: "dark" | "light" }) {
  const [data, setData] = useState<StripData | null>(null);
  useEffect(() => {
    let off = false;
    loadPartnerStrip().then((d) => { if (!off) setData(d); }).catch(() => {});
    return () => { off = true; };
  }, []);
  if (!data) return <div className={`mx-4 rounded-2xl animate-pulse ${theme === "dark" ? "h-[78px] bg-white/90" : "h-24 bg-gray-100"}`} />;
  return <PartnerStripView groups={visibleGroups(buildPartnerGroups(data))} theme={theme} speed={data.config.speed} />;
}
