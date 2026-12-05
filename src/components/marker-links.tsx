"use client";

import { useEffect } from "react";

const LINKED = "is-linked";

/**
 * Connects the ad and the list of items: hovering either one highlights the other,
 * and clicking marked text in the ad scrolls to its item.
 * Marked text carries data-refs="1 2"; list items carry data-item="1".
 */
export function MarkerLinks() {
  useEffect(() => {
    const clear = () => document.querySelectorAll(`.${LINKED}`).forEach((e) => e.classList.remove(LINKED));
    const light = (ns: string[]) => {
      for (const n of ns) {
        document.querySelectorAll(`[data-item="${n}"], [data-refs~="${n}"]`).forEach((e) => e.classList.add(LINKED));
      }
    };
    const refsAt = (t: EventTarget | null) => {
      const el = (t as Element | null)?.closest?.("[data-refs], [data-item]");
      if (!el) return null;
      return el.getAttribute("data-refs")?.split(" ") ?? [el.getAttribute("data-item")!];
    };
    const onOver = (e: MouseEvent) => {
      clear();
      // While the reviewer is writing a draft, leave the ad alone.
      if (document.querySelector("[data-annotating]")) return;
      const ns = refsAt(e.target);
      if (ns) light(ns);
    };
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("[data-refs]");
      if (!el || !window.getSelection()?.isCollapsed || (e.target as Element).closest("a")) return;
      const item = document.querySelector<HTMLElement>(`[data-item="${el.getAttribute("data-refs")!.split(" ")[0]}"]`);
      if (!item) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      item.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      item.classList.remove("flash");
      void item.offsetWidth; // restart the animation
      item.classList.add("flash");
    };
    document.addEventListener("mouseover", onOver);
    document.addEventListener("click", onClick);
    return () => { document.removeEventListener("mouseover", onOver); document.removeEventListener("click", onClick); clear(); };
  }, []);
  return null;
}
