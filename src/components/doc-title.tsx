"use client";

import { useEffect } from "react";

/**
 * Names the browser tab after data that's only known once the page has loaded, such as the ad's title.
 * (Metadata can't wait on the database here without holding up the page's instant first paint.)
 */
export function DocTitle({ title }: { title: string }) {
  useEffect(() => {
    const want = `${title} · ClearPath Review`;
    const apply = () => { if (document.title !== want) document.title = want; };
    apply();
    // Next writes the page's static title on navigation, sometimes after this runs. Win that race.
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
  return null;
}
