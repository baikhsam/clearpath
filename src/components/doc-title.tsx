"use client";

import { useEffect } from "react";

/**
 * Names the browser tab after data that's only known once the page has loaded, such as the ad's title.
 * (Metadata can't wait on the database here without holding up the page's instant first paint.)
 */
export function DocTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} · ClearPath Review`;
  }, [title]);
  return null;
}
