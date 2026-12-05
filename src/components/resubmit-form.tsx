"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Pin } from "@/components/redline";
import { applyFixes } from "@/lib/domain/fixes";
import { isProblem, type AdField, type Finding } from "@/lib/domain/types";

export interface FeedbackIssue extends Finding { id: number }

/** The submitter edits the ad in place; suggestions apply with one click and can be undone. */
export function ResubmitForm({ action, fields, issues, nextVersion, rows }: {
  action: (form: FormData) => Promise<void>;
  fields: AdField[];
  issues: FeedbackIssue[];
  nextVersion: number;
  rows: Record<string, number>;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.name, f.text])));
  const [applied, setApplied] = useState<Record<number, Record<string, string>>>({});
  const [pending, setPending] = useState(false);

  const current = useMemo(() => fields.map((f) => ({ ...f, text: values[f.name] ?? "" })), [fields, values]);
  const isOpen = (i: FeedbackIssue) => {
    if (applied[i.id]) return false;
    const text = current.find((f) => f.name === i.field)?.text ?? current.map((f) => f.text).join(" ");
    if (i.quoteInPrevious) return !(i.quote && text.includes(i.quote));
    return i.quote ? text.toLowerCase().includes(i.quote.toLowerCase()) : true;
  };
  const stillOpen = issues.filter((i) => isProblem(i) && isOpen(i)).length;

  const apply = (i: FeedbackIssue) => {
    const before = Object.fromEntries(current.map((f) => [f.name, f.text]));
    const next = applyFixes(current, [i]);
    setValues(Object.fromEntries(next.map((f) => [f.name, f.text])));
    setApplied((a) => ({ ...a, [i.id]: before }));
  };
  /** Puts the cursor on the quoted words in the ad's text, so the submitter can see what to change. */
  const show = (i: FeedbackIssue) => {
    const name = i.field ?? current.find((f) => i.quote && f.text.toLowerCase().includes(i.quote.toLowerCase()))?.name;
    const box = name ? document.getElementById(`f-${name}`) as HTMLTextAreaElement | null : null;
    if (!box || !i.quote) return;
    const at = box.value.toLowerCase().indexOf(i.quote.toLowerCase());
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (at >= 0) box.setSelectionRange(at, at + i.quote.length);
  };
  const undo = (i: FeedbackIssue) => {
    setValues(applied[i.id]);
    setApplied((a) => { const { [i.id]: _, ...rest } = a; void _; return rest; });
  };

  return (
    <form action={async (fd) => { setPending(true); try { await action(fd); } finally { setPending(false); } }}>
      <div className="head" style={{ marginTop: 0, justifyContent: "flex-end" }}>
        <div className="actions">
          <div className="row"><Button size="lg" type="submit" disabled={pending}>{pending ? "Resubmitting…" : `Resubmit as version ${nextVersion}`}</Button></div>
          <div className="reason">
            {stillOpen === 0 ? "Everything compliance raised is addressed." : `${stillOpen} ${stillOpen === 1 ? "problem is" : "problems are"} still open. Compliance will see ${stillOpen === 1 ? "it" : "them"}.`}
          </div>
        </div>
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <section className="panel" aria-label="Your ad">
          <div className="panel-b">
            {fields.map((f) => (
              <div className="field" key={f.name}>
                <label htmlFor={`f-${f.name}`}>{f.label}</label>
                <Textarea id={`f-${f.name}`} name={`field:${f.name}`} rows={rows[f.name] ?? 3} maxLength={4000} value={values[f.name] ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} className="border-[var(--input)] bg-card text-base leading-relaxed" />
              </div>
            ))}
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="note">Note to compliance <span className="subtle">(optional)</span></label>
              <Textarea id="note" name="note" rows={2} className="border-[var(--input)] bg-card" />
            </div>
          </div>
        </section>
        <section className="panel" aria-label="What to fix">
          <div className="panel-b">
            <div className="summary"><b>{stillOpen === 0 ? "All set. Resubmit when you're ready." : `${stillOpen} ${stillOpen === 1 ? "thing" : "things"} to fix`}</b></div>
            <div style={{ marginTop: 16 }}>
              {issues.map((i, k) => {
                const done = !isOpen(i);
                return (
                  <div className="item" key={i.id}>
                    <Pin n={k + 1} tone={done ? "fixed" : "problem"} />
                    <div>
                      <div className="item-t" style={done ? { color: "var(--muted-foreground)" } : undefined}>{i.title}</div>
                      {!done && <div className="muted">{i.quote && !i.explanation.includes(i.quote) && <><button type="button" className="quote quote-btn" onClick={() => show(i)} title="Show it in your ad">{i.quote}</button> </>}{i.explanation}</div>}
                      {!done && i.quote && !i.quoteInPrevious && i.explanation.includes(i.quote) && <button type="button" className="find-link" onClick={() => show(i)}>Show it in your ad</button>}
                      {!done && i.suggestion && <div className="fix"><b>Try:</b> {i.suggestion}</div>}
                      {applied[i.id] ? (
                        <div className="applied"><span aria-hidden="true">✓</span> Applied <Button variant="outline" size="sm" type="button" onClick={() => undo(i)}>Undo</Button></div>
                      ) : done ? (
                        <div className="applied"><span aria-hidden="true">✓</span> Looks fixed</div>
                      ) : i.replacement !== undefined ? (
                        <div className="item-a"><Button variant="outline" size="sm" type="button" onClick={() => apply(i)} className="border-[var(--input)]">Apply suggestion</Button></div>
                      ) : (
                        <div className="muted" style={{ fontSize: 13, marginTop: 8 }}>Edit the ad to fix this.</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </form>
  );
}
