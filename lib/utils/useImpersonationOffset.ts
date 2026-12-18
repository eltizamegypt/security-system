"use client";

import { useEffect,useState } from "react";

export function useImpersonationOffset(): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    const measure = () => {
      const el = document.querySelector("[data-imp-banner]");
      setH(el ? Math.round(el.getBoundingClientRect().height) : 0);
    };
    measure();
    const t = setTimeout(measure, 300);
    window.addEventListener("resize", measure);
    return () => { clearTimeout(t); window.removeEventListener("resize", measure); };
  }, []);
  return h;
}
