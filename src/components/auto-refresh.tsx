"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While an AI check is running, re-read the page every few seconds. */
export function AutoRefresh({ active, every = 2500 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), every);
    return () => clearInterval(t);
  }, [active, every, router]);
  return null;
}
