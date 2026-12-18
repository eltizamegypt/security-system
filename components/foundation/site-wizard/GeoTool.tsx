"use client";

import { useState } from "react";
import { ExternalLink,Link2,LocateFixed,Search } from "lucide-react";
import { INPUT } from "./WizardBits";

type Hit = { lat: string; lon: string; display_name: string };

export function parseCoords(text: string): { lat: number; lng: number } | null {
  const t = decodeURIComponent(text.trim());
  const pats = [/@(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/, /!3d(-?\d+\.?\d*)!4d(-?\d+\.?\d*)/, /[?&](?:q|ll|query|destination)=(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/, /^(-?\d+\.?\d*)\s*[,،\s]\s*(-?\d+\.?\d*)$/];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const lat = parseFloat(m[1]), lng = parseFloat(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

export default function GeoTool({
  lat, lng, hint, onPick,
}: { lat: string; lng: string; hint: string; onPick: (lat: string, lng: string) => void }) {
  const [mode, setMode] = useState<"search" | "link" | null>(null);
  const [q, setQ] = useState("");
  const [link, setLink] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const pick = (la: number, ln: number) => { onPick(la.toFixed(6), ln.toFixed(6)); setHits([]); setMode(null); setMsg("تم ضبط الإحداثيات"); };

  async function search() {
    const query = (q || hint).trim();
    if (!query) { setMsg("اكتب اسم الموقع أو عنوانه"); return; }
    setBusy(true); setMsg(""); setHits([]);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=ar&countrycodes=eg&q=${encodeURIComponent(query)}`);
      const j = (await r.json()) as Hit[];
      setHits(j);
      if (j.length === 0) setMsg("لا نتائج — جرّب اسم الحي أو المدينة، أو الصق رابط خرائط جوجل");
    } catch { setMsg("تعذّر البحث الآن — الصق رابط خرائط جوجل بدلًا من ذلك"); }
    setBusy(false);
  }

  function fromLink() {
    const c = parseCoords(link);
    if (c) { pick(c.lat, c.lng); setLink(""); }
    else setMsg("لم أجد إحداثيات في هذا الرابط. افتح الموقع في خرائط جوجل وانسخ الرابط من شريط العنوان (الروابط المختصرة maps.app.goo.gl غير مدعومة)، أو الصق الرقمين: 30.04, 31.23");
  }

  function here() {
    if (!navigator.geolocation) { setMsg("المتصفح لا يدعم تحديد الموقع"); return; }
    setBusy(true); setMsg("");
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); pick(p.coords.latitude, p.coords.longitude); },
      () => { setBusy(false); setMsg("لم يُسمح بتحديد الموقع"); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  const Btn = ({ on, onClick, icon, label }: { on?: boolean; onClick: () => void; icon: React.ReactNode; label: string }) => (
    <button type="button" onClick={onClick}
      className={`flex items-center gap-1.5 text-xs font-bold rounded-full px-3 py-2 border-2 active:scale-95 ${on ? "bg-brand-900 text-white border-brand-900" : "bg-white border-gray-200 text-brand-900"}`}>
      {icon} {label}
    </button>
  );
  const has = lat && lng;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap gap-2">
        <Btn on={mode === "search"} onClick={() => { setMode(mode === "search" ? null : "search"); setMsg(""); }} icon={<Search size={14} />} label="ابحث بالاسم" />
        <Btn on={mode === "link"} onClick={() => { setMode(mode === "link" ? null : "link"); setMsg(""); }} icon={<Link2 size={14} />} label="رابط خرائط جوجل" />
        <Btn onClick={here} icon={<LocateFixed size={14} />} label="موقعي الحالي" />
        {has && (
          <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-bold text-brand-sky-dark px-2 py-2"><ExternalLink size={14} /> تحقق على الخريطة</a>
        )}
      </div>
      {mode === "search" && (
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} className={INPUT} placeholder={hint || "اسم الموقع أو عنوانه"}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
          <button type="button" onClick={search} disabled={busy} className="shrink-0 px-4 rounded-2xl bg-brand-900 text-white text-sm font-bold disabled:opacity-50">{busy ? "..." : "بحث"}</button>
        </div>
      )}
      {mode === "link" && (
        <div className="flex gap-2">
          <input value={link} onChange={(e) => setLink(e.target.value)} className={INPUT} dir="ltr" placeholder="https://www.google.com/maps/@30.04,31.23..."
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); fromLink(); } }} />
          <button type="button" onClick={fromLink} className="shrink-0 px-4 rounded-2xl bg-brand-900 text-white text-sm font-bold">استخرج</button>
        </div>
      )}
      {hits.length > 0 && (
        <div className="space-y-1.5">
          {hits.map((h, i) => (
            <button key={i} type="button" onClick={() => pick(parseFloat(h.lat), parseFloat(h.lon))}
              className="w-full text-right text-xs bg-gray-50 hover:bg-brand-50 rounded-xl px-3 py-2.5 text-brand-900" dir="auto">{h.display_name}</button>
          ))}
        </div>
      )}
      {msg && <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-2">{msg}</p>}
    </div>
  );
}
