"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

/**
 * Confirms something that just happened on another page, then drops the one-time
 * query parameter that carried it, so a reload or a shared link doesn't repeat it.
 */
export function Flash({ id, message, param, link }: { id: string; message: string; param: string; link?: { label: string; href: string } }) {
  const router = useRouter();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    toast.success(message, { id, action: link && { label: link.label, onClick: () => router.push(link.href) } });
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [id, message, param, link, router]);
  return null;
}
