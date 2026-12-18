"use client";

import { useState } from "react";

export default function EqualLogo({
  src, alt, area, maxW, maxH, className = "",
}: {
  src: string; alt: string; area: number; maxW: number; maxH: number; className?: string;
}) {
  const [ratio, setRatio] = useState<number | null>(null);

  let w = 0, h = 0;
  if (ratio) {
    h = Math.sqrt(area / ratio);
    w = h * ratio;
    if (w > maxW) { w = maxW; h = w / ratio; }
    if (h > maxH) { h = maxH; w = h * ratio; }
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      decoding="async"
      onLoad={(e) => {
        const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
        if (nw && nh) setRatio(nw / nh);
      }}
      className={`object-contain shrink-0 ${className}`}
      style={ratio ? { width: Math.round(w), height: Math.round(h) } : { height: 24, width: "auto", opacity: 0 }}
    />
  );
}
