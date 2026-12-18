"use client";

import { useEffect,useRef,useState } from "react";
import { SPEEDS,type StripGroup,type StripSpeed } from "@/lib/utils/partnerStrip";
import { opticalSize,trimLogo,type TrimmedLogo } from "@/lib/utils/logoTrim";

type Theme = "dark" | "light";

const css = `
@keyframes partnerRun { from { transform: translateX(0) } to { transform: translateX(-50%) } }
.pstrip:hover .pstrip-track { animation-play-state: paused }
@media (prefers-reduced-motion: reduce) { .pstrip { overflow-x: auto } .pstrip-track { animation: none !important } .pstrip-copy { display: none !important } }
`;

type Size = [area: number, maxW: number, maxH: number];
const SIZES = {
  dark: { client: [2100, 74, 30] as Size, site: [520, 44, 17] as Size, height: 70, top: 44, low: 34, step: 28 },
  light: { client: [3600, 112, 40] as Size, site: [900, 72, 23] as Size, height: 88, top: 56, low: 42, step: 42 },
};

function sized([area, maxW, maxH]: Size, scale: number, capH: number): Size {
  return [area * scale * scale, maxW * scale, Math.min(capH, maxH * scale)];
}

function Mark({ url, white, name, size, textClass }: { url: string | null; white: boolean; name: string; size: Size; textClass: string }) {
  const [logo, setLogo] = useState<TrimmedLogo | null | undefined>(undefined);
  useEffect(() => {
    if (!url) return;
    let off = false;
    setLogo(undefined);
    void trimLogo(url).then((r) => { if (!off) setLogo(r); });
    return () => { off = true; };
  }, [url]);
  if (!url || logo === null) return <span className={`whitespace-nowrap text-gray-950 ${textClass}`}>{name}</span>;
  if (!logo) return <span aria-hidden="true" style={{ width: 44, height: 16 }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logo.src} alt={name} style={opticalSize(logo.ratio, ...size)} className={white ? "brightness-0" : ""} />;
}

function Diamonds({ small }: { small: boolean }) {
  const box = small ? "w-[5px] h-[5px]" : "w-[7px] h-[7px]";
  return (
    <>
      <span className={`${box} rotate-45 rounded-[1px] bg-brand-sky`} />
      <span className={`${box} rotate-45 rounded-[1px] bg-brand-lime`} />
    </>
  );
}

const INK = "#13182B";
const SOFT = "#d1d5db";

function Group({ g, theme }: { g: StripGroup; theme: Theme }) {
  const phone = theme === "dark";
  const z = SIZES[theme];
  const y1 = z.top - 1, y2 = z.height - 1;
  const bend = z.step * 0.42;
  return (
    <div className="flex items-start shrink-0" style={{ height: z.height }}>
      <div className="flex items-center justify-center px-1 border-b-2" style={{ height: z.top, borderColor: INK }}>
        <Mark url={g.logo} white={g.white} name={g.name} size={sized(z.client, g.scale, z.top - 6)} textClass={`font-extrabold ${phone ? "text-[13px]" : "text-[16px]"}`} />
      </div>
      <div aria-hidden="true" className="relative" style={{ width: z.step, height: z.height }}>
        <svg width={z.step} height={z.height} viewBox={`0 0 ${z.step} ${z.height}`} className="absolute inset-0 overflow-visible">
          <path d={`M0 ${y1} C ${bend} ${y1} ${z.step - bend} ${y2} ${z.step} ${y2}`} fill="none" stroke={INK} strokeWidth="2" />
        </svg>
        <span className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center ${phone ? "gap-[3px]" : "gap-1"}`} style={{ top: y1 - (phone ? 7 : 9) }}><Diamonds small={phone} /></span>
      </div>
      <div className={`relative flex items-center pb-1 ${phone ? "gap-3.5 pl-1.5 pr-3" : "gap-6 pl-2.5 pr-5"}`} style={{ marginTop: z.height - z.low, height: z.low }}>
        {g.items.map((it) => (
          <span key={it.key} className="flex items-center">
            <Mark url={it.logo} white={it.white} name={it.name} size={sized(z.site, it.scale, z.low - 8)} textClass={`font-bold ${phone ? "text-[10.5px]" : "text-[12.5px]"}`} />
          </span>
        ))}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5" style={{ background: `linear-gradient(90deg,${INK},${SOFT} 55%,transparent)` }} />
      </div>
      <span aria-hidden="true" className={`self-center w-px ${phone ? "mx-[18px]" : "mx-[30px]"}`} style={{ height: z.height - 18, background: `linear-gradient(transparent,${SOFT} 25%,${SOFT} 75%,transparent)` }} />
    </div>
  );
}

export default function PartnerStripView({ groups, theme, speed }: { groups: StripGroup[]; theme: Theme; speed: StripSpeed }) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const [m, setM] = useState({ times: 1, seconds: 30 });

  useEffect(() => {
    const el = box.current, one = first.current;
    if (!el || !one) return;
    const calc = () => {
      const w = one.offsetWidth;
      if (w < 20) return;
      const times = Math.max(1, Math.ceil(el.clientWidth / w));
      const seconds = Math.max(8, Math.round((w * times) / SPEEDS[speed]));
      setM((cur) => (cur.times === times && cur.seconds === seconds ? cur : { times, seconds }));
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el); ro.observe(one);
    return () => ro.disconnect();
  }, [groups, speed]);

  if (groups.length === 0) return null;
  const set = (ref?: typeof first) => (
    <div ref={ref} className="flex items-stretch shrink-0">{groups.map((g) => <Group key={g.key} g={g} theme={theme} />)}</div>
  );
  return (
    <div ref={box} dir="ltr" className="pstrip bg-white overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
      <style>{css}</style>
      <div className="pstrip-track flex w-max py-1" style={{ animation: `partnerRun ${m.seconds}s linear infinite`, willChange: "transform" }}>
        {[0, 1].map((half) => Array.from({ length: m.times }, (_, i) => {
          const original = half === 0 && i === 0;
          return <div key={`${half}-${i}`} aria-hidden={!original} className={`flex ${original ? "" : "pstrip-copy"}`}>{set(original ? first : undefined)}</div>;
        }))}
      </div>
    </div>
  );
}
