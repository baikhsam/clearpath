"use client";

import Link from "next/link";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;
  return (
    <main className="page">
      <section className="panel notice" role="alert" aria-labelledby="err-h">
        <TriangleAlert className="notice-icon" aria-hidden="true" />
        <h1 id="err-h">This page didn&apos;t load</h1>
        <p className="muted">Something went wrong on our side. Try again, and if it keeps happening, let the ClearPath team know.</p>
        <div className="notice-actions">
          <Button onClick={() => retry()}>Try again</Button>
          <Button variant="outline" asChild><Link href="/">Back to the queue</Link></Button>
        </div>
        {digest && <p className="subtle notice-ref">Reference: {digest}</p>}
      </section>
    </main>
  );
}
