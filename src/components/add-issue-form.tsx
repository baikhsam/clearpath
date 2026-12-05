"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface AddIssueState {
  error?: string;
  /** What was typed, sent back on an error so nothing has to be retyped. */
  values?: Record<string, string>;
  /** Bumps on every submit, so the form remounts with the right values. */
  n?: number;
}

/** Raises an issue by typing the text instead of selecting it in the ad: for keyboard and screen-reader users. */
export function AddIssueForm({ action }: { action: (prev: AddIssueState, form: FormData) => Promise<AddIssueState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const v = state.values ?? {};
  return (
    <details className="checked addissue" open={Boolean(state.error)}>
      <summary>Add an issue by typing the text</summary>
      <form key={state.n ?? 0} action={formAction} className="addissue-f">
        <div>
          <label className="flabel" htmlFor="ai-quote">Text in the ad</label>
          <Input id="ai-quote" name="quote" defaultValue={v.quote} required placeholder="Copy it exactly from the ad" className="h-9 border-[var(--input)] bg-card" />
        </div>
        <div>
          <label className="flabel" htmlFor="ai-title">Issue</label>
          <Input id="ai-title" name="title" defaultValue={v.title} required maxLength={80} placeholder="e.g. Unsupported claim" className="h-9 border-[var(--input)] bg-card" />
        </div>
        <div>
          <label className="flabel" htmlFor="ai-why">What&apos;s wrong</label>
          <Textarea id="ai-why" name="explanation" defaultValue={v.explanation} required rows={2} maxLength={600} placeholder="One sentence the submitter will understand" className="border-[var(--input)] bg-card" />
        </div>
        <div className="formgrid">
          <div>
            <label className="flabel" htmlFor="ai-sev">Severity</label>
            <select id="ai-sev" name="severity" className="native" defaultValue={v.severity ?? "must_fix"}>
              <option value="must_fix">Must fix</option>
              <option value="should_fix">Should fix</option>
              <option value="note">Note</option>
            </select>
          </div>
          <div>
            <label className="flabel" htmlFor="ai-fix">Replace with <span className="subtle">(optional)</span></label>
            <Input id="ai-fix" name="replacement" defaultValue={v.replacement} maxLength={600} placeholder="Exact new wording" className="h-9 border-[var(--input)] bg-card" />
          </div>
        </div>
        {state.error && <p role="alert" style={{ fontSize: 13, color: "var(--delete-ink)", fontWeight: 500 }}>{state.error}</p>}
        <div><Button type="submit" variant="outline" size="sm" disabled={pending} className="border-[var(--input)]">{pending ? "Adding…" : "Add issue"}</Button></div>
      </form>
    </details>
  );
}
