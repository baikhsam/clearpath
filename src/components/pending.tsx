"use client";

import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

type ButtonProps = ComponentProps<typeof Button>;

/** A submit button that turns itself off and says what it's doing while its form's action runs. */
export function SubmitButton({ children, pendingText, disabled, ...props }: ButtonProps & { pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={disabled || pending} aria-busy={pending || undefined} {...props}>
      {pending ? <><span className="spinner spinner-sm" aria-hidden="true" />{pendingText}</> : children}
    </Button>
  );
}

/*
 * The review decision: Approve and Send back sit at the top of the page and again under the note,
 * but all submit the one form that holds the note. useFormStatus only works inside that form, so
 * a probe inside it shares the status with every decision button on the page. The form data can't
 * say which button was pressed (React reserves a button's name when its formAction is a function),
 * so each button records that itself when clicked.
 */
interface Decision { pending: boolean; setPending: (p: boolean) => void; clicked: string | null; setClicked: (i: string) => void }
const DecisionContext = createContext<Decision | null>(null);

export function DecisionProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState(false);
  const [clicked, setClicked] = useState<string | null>(null);
  return <DecisionContext.Provider value={{ pending, setPending, clicked, setClicked }}>{children}</DecisionContext.Provider>;
}

/** Render inside the decision form. */
export function DecisionProbe() {
  const { pending } = useFormStatus();
  const setPending = useContext(DecisionContext)?.setPending;
  useEffect(() => { setPending?.(pending); }, [setPending, pending]);
  return null;
}

export function DecisionButton({ intent, action, pendingText, children, disabled, ...props }: ButtonProps & {
  intent: string;
  action: (form: FormData) => Promise<void>;
  pendingText: string;
}) {
  const ctx = useContext(DecisionContext);
  const pending = ctx?.pending ?? false;
  const mine = pending && ctx?.clicked === intent;
  return (
    <Button form="decision" type="submit" formAction={action} onClick={() => ctx?.setClicked(intent)} disabled={disabled || pending} aria-busy={mine || undefined} {...props}>
      {mine ? <><span className="spinner spinner-sm" aria-hidden="true" />{pendingText}</> : children}
    </Button>
  );
}
