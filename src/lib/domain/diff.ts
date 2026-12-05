import { diffArrays } from "diff";
import type { AdField } from "./types";

export type SegmentKind = "equal" | "insert" | "delete";
export interface Segment {
  kind: SegmentKind;
  text: string;
  /** Changes are numbered 1, 2, 3… in reading order. An edit (delete + insert) shares one id. */
  changeId?: number;
}
export interface FieldDiff {
  name: string;
  label: string;
  segments: Segment[];
}
export interface Change {
  id: number;
  field: string;
  label: string;
  inserted: string;
  deleted: string;
}

/**
 * Splits text into words, spaces and trailing punctuation. Numbers like "7.99%"
 * and "$10,000" stay whole, so a changed rate reads as one changed word.
 */
export function tokenize(text: string): string[] {
  return text.match(/\s+|[^\s.,!?;:–—]+(?:[.,:][^\s.,!?;:–—]+)*|[.,!?;:–—]/g) ?? [];
}

function rawSegments(prev: string, next: string): Segment[] {
  if (prev === next) return next ? [{ kind: "equal", text: next }] : [];
  if (!prev) return [{ kind: "insert", text: next }];
  if (!next) return [{ kind: "delete", text: prev }];
  return diffArrays(tokenize(prev), tokenize(next)).map((p) => ({
    kind: p.added ? "insert" : p.removed ? "delete" : "equal",
    text: p.value.join(""),
  }));
}

/** Moves spaces at the edges of a mark into the neighbouring unchanged text, then merges. */
function tidy(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  const push = (s: Segment) => {
    if (!s.text) return;
    const last = out[out.length - 1];
    if (last && last.kind === s.kind && s.kind === "equal") last.text += s.text;
    else out.push({ ...s });
  };
  for (const s of segments) {
    if (s.kind === "equal") { push(s); continue; }
    const lead = s.text.match(/^\s*/)![0];
    const trail = s.text.slice(lead.length).match(/\s*$/)![0];
    const core = s.text.slice(lead.length, s.text.length - trail.length);
    push({ kind: "equal", text: lead });
    if (core) push({ kind: s.kind, text: core });
    else push({ kind: "equal", text: s.kind === "insert" ? s.text : "" });
    push({ kind: "equal", text: trail });
  }
  return out;
}

/** Word-level comparison of two versions, field by field. `prev` null means a brand-new ad. */
export function diffFields(prev: AdField[] | null, next: AdField[]): FieldDiff[] {
  const names = next.map((f) => f.name);
  for (const f of prev ?? []) if (!names.includes(f.name)) names.push(f.name);

  let changeId = 0;
  return names.map((name) => {
    const a = prev?.find((f) => f.name === name);
    const b = next.find((f) => f.name === name);
    const label = (b ?? a)!.label;
    if (!prev) return { name, label, segments: b!.text ? [{ kind: "equal" as const, text: b!.text }] : [] };

    const segments = tidy(rawSegments(a?.text ?? "", b?.text ?? ""));
    // Number changes: a run of marks separated only by spaces counts as one change.
    let open = false;
    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      if (s.kind === "equal") {
        if (!/^\s+$/.test(s.text)) open = false;
        continue;
      }
      if (!open) { changeId++; open = true; }
      s.changeId = changeId;
    }
    return { name, label, segments };
  });
}

export function listChanges(diffs: FieldDiff[]): Change[] {
  const byId = new Map<number, Change>();
  for (const d of diffs) {
    for (const s of d.segments) {
      if (s.changeId === undefined) continue;
      const c = byId.get(s.changeId) ?? { id: s.changeId, field: d.name, label: d.label, inserted: "", deleted: "" };
      if (s.kind === "insert") c.inserted = c.inserted ? `${c.inserted} ${s.text}` : s.text;
      if (s.kind === "delete") c.deleted = c.deleted ? `${c.deleted} ${s.text}` : s.text;
      byId.set(s.changeId, c);
    }
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** Share of text that is unchanged, from 0 to 1. */
export function similarity(a: AdField[], b: AdField[]): number {
  const diffs = diffFields(a, b);
  let same = 0;
  for (const d of diffs) for (const s of d.segments) if (s.kind === "equal") same += s.text.length;
  const total = a.reduce((n, f) => n + f.text.length, 0) + b.reduce((n, f) => n + f.text.length, 0);
  return total === 0 ? 1 : Math.min(1, (2 * same) / total);
}
