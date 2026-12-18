"use client";

import { useRef,useState } from "react";

const THRESHOLD = 90;

export default function SwipeToDismiss({ onDismiss, children }: { onDismiss: () => void; children: React.ReactNode }) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const reset = () => { start.current = null; setDx(0); };

  return (
    <div className="overflow-hidden border-b border-gray-50 last:border-0 bg-gray-100">
      <div
        className="bg-white"
        style={{ touchAction: "pan-y", transform: `translateX(${dx}px)`, transition: dx === 0 ? "transform .15s" : "none", opacity: 1 - Math.min(Math.abs(dx) / 240, 0.6) }}
        onTouchStart={(e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; swiped.current = false; }}
        onTouchMove={(e) => {
          if (!start.current) return;
          const x = e.touches[0].clientX - start.current.x;
          const y = e.touches[0].clientY - start.current.y;
          if (!swiped.current && (Math.abs(x) < 10 || Math.abs(x) < Math.abs(y))) return;
          swiped.current = true;
          setDx(x);
        }}
        onTouchEnd={() => { const far = Math.abs(dx) >= THRESHOLD; reset(); if (far) onDismiss(); }}
        onTouchCancel={reset}
        onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.preventDefault(); e.stopPropagation(); } }}
      >
        {children}
      </div>
    </div>
  );
}
