"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { AdPreview } from "@/components/ad-preview";
import { Redline } from "@/components/redline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { overlayDraft, toFieldRange, type FieldRange } from "@/lib/domain/annotate";
import type { RenderField } from "@/lib/domain/markers";
import type { AdField, Channel, Severity } from "@/lib/domain/types";
import { boundaryPos, boxOf } from "./selection-dom";

export interface AddIssueAtInput {
  field: string; start: number; end: number; quote: string;
  title: string; explanation: string; severity: Severity; replacement?: string;
}
export type AddIssueAt = (input: AddIssueAtInput) => Promise<{ error?: string }>;

type Mode = "flag" | "edit" | "remove";
interface Draft { range: FieldRange; mode: Mode; replacement: string }
type Box = { top: number; bottom: number; left: number; right: number };

const CARD_WIDTH = 340;
const TOOL_WIDTH = 320;
const DEFAULT_TITLE: Record<Mode, string> = { flag: "", edit: "Suggested wording", remove: "Suggested removal" };
/** A flagged problem blocks approval by default. A suggested edit or removal is a recommendation until the reviewer says otherwise. */
const DEFAULT_SEVERITY: Record<Mode, Severity> = { flag: "must_fix", edit: "should_fix", remove: "should_fix" };

/**
 * The ad, where the reviewer can select text to flag an issue or suggest an edit, like comments and
 * suggestions in a doc. The draft is drawn into the ad as it's written: selected text is highlighted,
 * and a suggested edit shows the old words struck through and the new words after them.
 */
export function AnnotatableAd({ channel, fields, text, canAnnotate, action }: {
  channel: Channel;
  fields: RenderField[];
  /** The current version's text, which the marks above are drawn from. */
  text: AdField[];
  canAnnotate: boolean;
  action: AddIssueAt;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<{ range: FieldRange; box: Box; width: number } | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  const readSelection = useCallback(() => {
    const el = root.current, sel = window.getSelection();
    if (!el || !sel || sel.isCollapsed || !sel.rangeCount) return setTool(null);
    const r = sel.getRangeAt(0);
    if (!el.contains(r.commonAncestorContainer)) return setTool(null);
    const range = toFieldRange(text, boundaryPos(el, r.startContainer, r.startOffset, "start"), boundaryPos(el, r.endContainer, r.endOffset, "end"));
    if (!range) return setTool(null);
    const base = el.getBoundingClientRect(), rect = r.getBoundingClientRect();
    setTool({ range, box: { top: rect.top - base.top, bottom: rect.bottom - base.top, left: rect.left - base.left, right: rect.right - base.left }, width: el.clientWidth });
  }, [text]);

  // Show the toolbar once a selection settles: on release for mouse and touch, after a pause for the keyboard.
  useEffect(() => {
    if (!canAnnotate || draft) return;
    let down = false, timer: ReturnType<typeof setTimeout> | undefined;
    const onDown = () => { down = true; };
    const onUp = () => { down = false; setTimeout(readSelection, 0); };
    const onChange = () => { clearTimeout(timer); if (!down) timer = setTimeout(readSelection, 150); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("pointerup", onUp);
    document.addEventListener("selectionchange", onChange);
    return () => { clearTimeout(timer); document.removeEventListener("pointerdown", onDown); document.removeEventListener("pointerup", onUp); document.removeEventListener("selectionchange", onChange); };
  }, [canAnnotate, draft, readSelection]);

  const start = useCallback((mode: Mode, replacement?: string) => {
    if (!tool) return;
    setDraft({ range: tool.range, mode, replacement: replacement ?? (mode === "edit" ? tool.range.quote : "") });
    setTool(null);
    window.getSelection()?.removeAllRanges();
  }, [tool]);

  // With text selected, typing replaces it and Backspace removes it, as in a doc's suggesting mode.
  useEffect(() => {
    if (!tool || draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element)?.closest?.("input, textarea, select")) return;
      if (e.key === "Escape") { setTool(null); window.getSelection()?.removeAllRanges(); return; }
      if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); start("remove"); return; }
      if (e.key.length === 1) { e.preventDefault(); start("edit", e.key); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tool, draft, start]);

  // Keep the popover next to the draft as the suggested words change its size.
  useLayoutEffect(() => {
    if (!draft || !root.current) return setBox(null);
    const b = boxOf(root.current, ".sg");
    // Keep the card inside the ad panel.
    setBox(b && { ...b, left: Math.max(0, Math.min(b.left, root.current.clientWidth - CARD_WIDTH)) });
  }, [draft]);

  const shown = fields.map((f) => ({
    name: f.name, label: f.label, empty: f.segments.length === 0,
    node: <Redline field={f.name} segments={draft && draft.range.field === f.name
      ? overlayDraft(f.segments, { start: draft.range.start, end: draft.range.end, replacement: draft.mode === "flag" ? undefined : draft.mode === "remove" ? "" : draft.replacement })
      : f.segments} />,
  }));

  return (
    <div ref={root} className="annot" data-annotating={draft ? "" : undefined}>
      <AdPreview channel={channel} fields={shown} />
      {tool && !draft && <Toolbar box={tool.box} width={tool.width} onPick={start} />}
      {draft && box && <DraftCard key={`${draft.range.field}:${draft.range.start}`} draft={draft} box={box} setDraft={setDraft} action={action} />}
    </div>
  );
}

function Toolbar({ box, width, onPick }: { box: Box; width: number; onPick: (m: Mode) => void }) {
  // Centered over the selection, but kept inside the ad panel.
  const center = Math.max(TOOL_WIDTH / 2, Math.min((box.left + box.right) / 2, width - TOOL_WIDTH / 2));
  return (
    <div className="annot-tool" role="toolbar" aria-label="Selected text" style={{ top: Math.max(0, box.top - 44), left: center }}
      // Keep the selection while clicking the toolbar.
      onPointerDown={(e) => e.preventDefault()}>
      <button type="button" onClick={() => onPick("flag")}>Flag issue</button>
      <button type="button" onClick={() => onPick("edit")}>Suggest edit</button>
      <button type="button" onClick={() => onPick("remove")}>Suggest removal</button>
    </div>
  );
}

function DraftCard({ draft, box, setDraft, action }: { draft: Draft; box: Box; setDraft: (d: Draft | null) => void; action: AddIssueAt }) {
  const [title, setTitle] = useState(DEFAULT_TITLE[draft.mode]);
  const [explanation, setExplanation] = useState("");
  const [severity, setSeverity] = useState<Severity>(DEFAULT_SEVERITY[draft.mode]);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const card = useRef<HTMLFormElement>(null);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = first.current;
    if (!el) return;
    el.focus();
    if (draft.mode !== "edit") return;
    // Opened with the button: select the old words to type over. Opened by typing: keep typing after that key.
    if (el.value === el.dataset.quote) el.select();
    else el.setSelectionRange(el.value.length, el.value.length);
  }, [draft.mode]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDraft(null); };
    const onDown = (e: PointerEvent) => { if (card.current && !card.current.contains(e.target as Node)) setDraft(null); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [setDraft]);

  const setMode = (mode: Mode) => {
    if (title === DEFAULT_TITLE[draft.mode]) setTitle(DEFAULT_TITLE[mode]);
    if (severity === DEFAULT_SEVERITY[draft.mode]) setSeverity(DEFAULT_SEVERITY[mode]);
    setDraft({ ...draft, mode, replacement: mode === "edit" ? draft.range.quote : "" });
  };

  const submit = () => startTransition(async () => {
    const { field, start, end, quote } = draft.range;
    const res = await action({
      field, start, end, quote, severity, title: title.trim(), explanation: explanation.trim(),
      replacement: draft.mode === "flag" ? undefined : draft.mode === "remove" ? "" : draft.replacement,
    });
    if (res.error) setError(res.error); else setDraft(null);
  });

  const heading = draft.mode === "flag" ? "Flag an issue" : draft.mode === "edit" ? "Suggest an edit" : "Suggest removing this";
  return (
    <form ref={card} className="annot-card" aria-label={heading} style={{ top: box.bottom + 8, left: box.left }}
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } }}>
      <div className="annot-h">
        <b>{heading}</b>
        <span className="subtle">“{draft.range.quote.length > 60 ? draft.range.quote.slice(0, 57) + "…" : draft.range.quote}”</span>
      </div>
      {draft.mode === "edit" && (
        <div>
          <label className="flabel" htmlFor="an-fix">Replace with</label>
          <Input id="an-fix" ref={first} data-quote={draft.range.quote} value={draft.replacement} maxLength={600} className="h-9 border-[var(--input)] bg-card"
            onChange={(e) => setDraft({ ...draft, replacement: e.target.value })}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) { e.preventDefault(); document.getElementById("an-title")?.focus(); } }} />
        </div>
      )}
      <div>
        <label className="flabel" htmlFor="an-title">Issue</label>
        <Input id="an-title" ref={draft.mode === "edit" ? undefined : first} value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80}
          placeholder="e.g. Unsupported claim" className="h-9 border-[var(--input)] bg-card" />
      </div>
      <div>
        <label className="flabel" htmlFor="an-why">What&apos;s wrong</label>
        <Textarea id="an-why" value={explanation} onChange={(e) => setExplanation(e.target.value)} required rows={2} maxLength={600}
          placeholder="One sentence the submitter will understand" className="border-[var(--input)] bg-card" />
      </div>
      <div className="annot-row">
        <label className="flabel" htmlFor="an-sev" style={{ margin: 0 }}>Severity</label>
        <select id="an-sev" className="native" value={severity} onChange={(e) => setSeverity(e.target.value as Severity)}>
          <option value="must_fix">Must fix</option>
          <option value="should_fix">Should fix</option>
          <option value="note">Note</option>
        </select>
      </div>
      {error && <p role="alert" className="annot-err">{error}</p>}
      <div className="annot-row">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Adding…" : "Add issue"}</Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>Cancel</Button>
        <span className="annot-modes">
          {draft.mode !== "flag" && <button type="button" onClick={() => setMode("flag")}>No fix</button>}
          {draft.mode !== "edit" && <button type="button" onClick={() => setMode("edit")}>Suggest edit</button>}
          {draft.mode !== "remove" && <button type="button" onClick={() => setMode("remove")}>Remove</button>}
        </span>
      </div>
    </form>
  );
}
