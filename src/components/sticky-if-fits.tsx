"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Keeps the ad in view while the reviewer scrolls the list of issues, but only when the whole
 * ad fits on screen: a sticky panel taller than the window would hide its own bottom.
 */
export function StickyIfFits({ children, className = "" }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const check = () => setFits(node.offsetHeight + 32 <= window.innerHeight);
    const ro = new ResizeObserver(check);
    ro.observe(node);
    window.addEventListener("resize", check);
    check();
    return () => { ro.disconnect(); window.removeEventListener("resize", check); };
  }, []);
  return <div ref={el} className={`${className}${fits ? " is-sticky" : ""}`}>{children}</div>;
}
