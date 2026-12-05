"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="page">
      <section className="panel notice" aria-labelledby="nf-h">
        <FileQuestion className="notice-icon" aria-hidden="true" />
        <h1 id="nf-h">We couldn&apos;t find that page</h1>
        <p className="muted">The ad may have been removed, or the link has a typo in it.</p>
        <Suspense fallback={<Back href="/" label="Back to the queue" />}>
          <BackHome />
        </Suspense>
      </section>
    </main>
  );
}

/** Submitters go back to their own ads; everyone else to the queue. */
function BackHome() {
  const path = usePathname();
  const slug = path.startsWith("/my/") ? path.split("/")[2] : null;
  return slug ? <Back href={`/my/${slug}`} label="Back to my ads" /> : <Back href="/" label="Back to the queue" />;
}

function Back({ href, label }: { href: string; label: string }) {
  return <Button asChild><Link href={href}>{label}</Link></Button>;
}
