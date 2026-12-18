export function TinyRing({ pct, color }: { pct: number | null; color: string }) {
  const dash = pct === null ? 0 : (pct / 100) * 100.5;
  return (
    <svg viewBox="0 0 40 40" className="w-5 h-5 -rotate-90 shrink-0">
      <circle cx="20" cy="20" r="16" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="7" />
      <circle cx="20" cy="20" r="16" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${dash} 100.5`} className="transition-all duration-700" />
    </svg>
  );
}
