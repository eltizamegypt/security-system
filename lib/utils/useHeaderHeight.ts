"use client";

import { useLayoutEffect,useState } from "react";

export function useHeaderHeight(): { headerH: number; navH: number } {
  const [headerH, setHeaderH] = useState(0);
  const [navH, setNavH] = useState(0);

  useLayoutEffect(() => {
    let raf = 0;

    function measure() {
      const header = document.querySelector("header");
      const nav = document.querySelector("[data-bottom-nav]");
      if (header) setHeaderH(Math.max(0, header.getBoundingClientRect().bottom));
      if (nav) setNavH(nav.getBoundingClientRect().height);
    }

    function onScroll() {
      if (raf) return;
      raf = requestAnimationFrame(() => { raf = 0; measure(); });
    }

    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", onScroll, { passive: true });

    const header = document.querySelector("header");
    let ro: ResizeObserver | null = null;
    let mo: MutationObserver | null = null;
    if (header) {
      ro = new ResizeObserver(measure);
      ro.observe(header);
      mo = new MutationObserver(measure);
      mo.observe(header, { attributes: true, attributeFilter: ["style"] });
    }

    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      mo?.disconnect();
    };
  }, []);

  return { headerH, navH };
}
