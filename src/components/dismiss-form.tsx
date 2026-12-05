"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/pending";

/** Dismissing needs a reason, but the box for it only opens when the reviewer asks to dismiss. */
export function DismissForm({ id, title, action }: { id: number; title: string; action: (form: FormData) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  // After Cancel or Esc, put focus back where it was, on the Dismiss… button.
  const refocus = useRef(false);
  useEffect(() => { if (!open && refocus.current) { refocus.current = false; trigger.current?.focus(); } }, [open]);
  const close = () => { refocus.current = true; setOpen(false); };

  if (!open) {
    return (
      <div className="item-a">
        <Button ref={trigger} variant="ghost" size="sm" type="button" className="dismiss-open" onClick={() => setOpen(true)} aria-label={`Dismiss “${title}”…`}>
          Dismiss…
        </Button>
      </div>
    );
  }
  return (
    <form className="item-a dismiss" action={action} onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}>
      <label className="sr-only" htmlFor={`why-${id}`}>Why dismiss “{title}”?</label>
      <Input id={`why-${id}`} name="reason" required minLength={3} maxLength={300} autoFocus placeholder="Why dismiss it? (required)" className="h-8 border-[var(--input)] bg-card text-sm" />
      <SubmitButton variant="outline" size="sm" pendingText="Dismissing…" className="border-[var(--input)]">Dismiss</SubmitButton>
      <Button variant="ghost" size="sm" type="button" onClick={close}>Cancel</Button>
    </form>
  );
}
