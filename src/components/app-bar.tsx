"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { resetDemo } from "@/app/actions";

interface Person { slug: string; name: string; org: string; kind: "marketing" | "affiliate" }

export function AppBar({ reviewer, submitters }: { reviewer: string; submitters: Person[] }) {
  const path = usePathname();
  const slug = path.startsWith("/my/") ? path.split("/")[2] : null;
  const me = submitters.find((s) => s.slug === slug);
  const home = me ? `/my/${me.slug}` : "/";
  // Reset erases everyone's changes, so it takes a second click to confirm.
  const [armed, setArmed] = useState(false);
  const label = me ? `${me.kind === "affiliate" ? "Affiliate" : "Marketing"} · ${me.name}` : `Compliance · ${reviewer}`;

  // Signed-out visitors see only the brand: no demo roles before the password.
  if (path === "/login") return <header className="bar"><span className="brandmark"><i aria-hidden="true" />ClearPath Review</span></header>;

  return (
    <header className="bar">
      <Link className="brandmark" href={home}><i aria-hidden="true" />ClearPath Review</Link>
      <nav className="nav" aria-label="Main">
        {me ? (
          <>
            <Link href={home} aria-current={path === home || path.startsWith(`${home}/ads/`) ? "page" : undefined}>My ads</Link>
            <Link href={`${home}/new`} aria-current={path === `${home}/new` ? "page" : undefined}>Submit an ad</Link>
          </>
        ) : (
          <>
            <Link href="/" aria-current={path === "/" || path.startsWith("/review/") ? "page" : undefined}>Queue</Link>
            <Link href="/history" aria-current={path === "/history" ? "page" : undefined}>Activity</Link>
          </>
        )}
      </nav>
      <div className="role">
        <span className="muted">Demo · viewing as</span>
        <DropdownMenu onOpenChange={(open) => { if (open) setArmed(false); }}>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="h-9 border-[var(--input)]"><span className="role-label">{label}</span><ChevronDown aria-hidden="true" className="opacity-60" /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel>Compliance</DropdownMenuLabel>
            <DropdownMenuItem asChild><Link href="/">{reviewer} · Reviewer</Link></DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Submitters</DropdownMenuLabel>
            {submitters.map((s) => (
              <DropdownMenuItem key={s.slug} asChild>
                <Link href={`/my/${s.slug}`}>{s.name} · {s.org}</Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            {armed ? (
              <form action={resetDemo} onSubmit={() => { toast.loading("Resetting demo data…", { id: "reset" }); }}>
                <DropdownMenuItem asChild>
                  <button type="submit" className="w-full font-medium text-[var(--delete-ink)]">Confirm: erase all changes and reset</button>
                </DropdownMenuItem>
              </form>
            ) : (
              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setArmed(true); }}>Reset demo data…</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
