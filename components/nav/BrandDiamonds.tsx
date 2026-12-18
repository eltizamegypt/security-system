export function BrandDiamonds({ size = 8 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-hidden="true">
      <span className="rotate-45 rounded-[2px] bg-brand-sky" style={{ width: size, height: size }} />
      <span className="rotate-45 rounded-[2px] bg-brand-lime" style={{ width: size, height: size }} />
    </span>
  );
}
