import type { Change, FieldDiff, SegmentKind } from "./diff";
import type { AdField, Finding } from "./types";

export type MarkerTone = "problem" | "fixed" | "change";

/** One numbered pin: a change, a problem, or both. Pin n in the ad is item n in the list. */
export interface Marker<T extends Finding> {
  n: number;
  tone: MarkerTone;
  field: string | null;
  change: Change | null;
  issues: T[];
  /** Earlier issues this change fixed. */
  fixes: T[];
  /** False when the marker has no spot in the ad (e.g. a whole-ad problem). */
  placed: boolean;
}

export interface RenderSegment {
  kind: SegmentKind;
  text: string;
  /** Where this text starts in the field's current text. A deletion sits at the position it was removed from. */
  start: number;
  /** Wavy underline: an open problem is about this text. */
  problem: boolean;
  pin?: { n: number; tone: MarkerTone };
  /** Numbers of the items this text belongs to (its change, or the problem it's quoted by). */
  refs?: number[];
  /** The reviewer's unsaved draft: text they selected, or the words a suggested edit removes or adds. */
  suggest?: "selected" | "removed" | "added";
}

export interface RenderField { name: string; label: string; segments: RenderSegment[] }

interface Piece { kind: SegmentKind; text: string; start: number; changeId?: number; problem: boolean; pin?: { n: number; tone: MarkerTone }; refs?: number[] }
interface Draft<T extends Finding> { fieldIdx: number; start: number; field: string | null; change: Change | null; issues: T[]; fixes: T[]; span?: [number, number] }

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

function locate(text: string, quote: string): number {
  const at = text.indexOf(quote);
  return at !== -1 ? at : text.toLowerCase().indexOf(quote.toLowerCase());
}

/**
 * Decides where pins go and which text gets the problem underline.
 * Problems inside a change share its pin; problems in unchanged text get their own.
 */
export function buildMarkers<T extends Finding>(
  diffs: FieldDiff[],
  current: AdField[],
  open: T[],
  fixedEarlier: T[],
): { markers: Marker<T>[]; fields: RenderField[] } {
  // 1. Current-text offsets for every segment, and each change's span.
  const pieces: Piece[][] = [];
  const changes = new Map<number, Draft<T> & { end: number; inserted: string; deleted: string; hasInsert: boolean }>();
  diffs.forEach((d, fieldIdx) => {
    let pos = 0;
    const list: Piece[] = [];
    for (const s of d.segments) {
      list.push({ kind: s.kind, text: s.text, start: pos, changeId: s.changeId, problem: false });
      if (s.changeId !== undefined) {
        const c = changes.get(s.changeId) ?? { fieldIdx, start: pos, end: pos, field: d.name, change: null, issues: [], fixes: [], inserted: "", deleted: "", hasInsert: false };
        if (s.kind === "insert") { c.end = pos + s.text.length; c.hasInsert = true; c.inserted += (c.inserted ? " " : "") + s.text; }
        if (s.kind === "delete") c.deleted += (c.deleted ? " " : "") + s.text;
        changes.set(s.changeId, c);
      }
      if (s.kind !== "delete") pos += s.text.length;
    }
    pieces.push(list);
  });
  for (const [id, c] of changes) c.change = { id, field: c.field!, label: diffs[c.fieldIdx].label, inserted: c.inserted, deleted: c.deleted };

  // 2. Place each open issue: on a change it overlaps, at its own quote, or unplaced.
  const drafts: Draft<T>[] = [...changes.values()];
  const unplaced: T[] = [];
  const spans: { fieldIdx: number; span: [number, number]; owner: Draft<T> }[] = [];
  for (const issue of open) {
    if (issue.quoteInPrevious && issue.quote) {
      const c = [...changes.values()].find((c) => (!issue.field || c.field === issue.field) && norm(c.deleted).includes(norm(issue.quote!)));
      if (c) c.issues.push(issue); else unplaced.push(issue);
      continue;
    }
    const fieldIdx = diffs.findIndex((d) => d.name === issue.field);
    const text = current.find((f) => f.name === issue.field)?.text ?? "";
    const at = issue.quote && fieldIdx !== -1 ? locate(text, issue.quote) : -1;
    if (at === -1) { unplaced.push(issue); continue; }
    const span: [number, number] = [at, at + issue.quote!.length];
    const c = [...changes.values()].find((c) => c.fieldIdx === fieldIdx && c.hasInsert && c.start < span[1] && span[0] < c.end);
    let owner: Draft<T> = c!;
    if (c) c.issues.push(issue);
    else drafts.push(owner = { fieldIdx, start: at, field: issue.field!, change: null, issues: [issue], fixes: [], span });
    spans.push({ fieldIdx, span, owner });
  }

  // 3. Credit each fixed issue to the change that removed or replaced its text;
  //    otherwise to the first clean pure insertion, preferring the same field.
  const leftoverFixes: T[] = [];
  const clean = [...changes.values()].filter((c) => c.issues.length === 0).sort((a, b) => a.fieldIdx - b.fieldIdx || a.start - b.start);
  const overlaps = (x: string, y: string) => { const [p, q] = [norm(x), norm(y)]; return Boolean(p && q && (p.includes(q) || q.includes(p))); };
  for (const fx of fixedEarlier) {
    const byDeletion = fx.quote ? clean.find((c) => c.deleted && overlaps(c.deleted, fx.quote!)) : undefined;
    const inserts = clean.filter((c) => c.hasInsert && !c.deleted);
    const c = byDeletion ?? inserts.find((c) => c.field === fx.field) ?? inserts[0];
    if (c) c.fixes.push(fx); else leftoverFixes.push(fx);
  }

  // 4. Number in reading order.
  drafts.sort((a, b) => a.fieldIdx - b.fieldIdx || a.start - b.start);
  const tone = (d: { issues: T[]; fixes: T[] }): MarkerTone => (d.issues.length ? "problem" : d.fixes.length ? "fixed" : "change");
  const markers: Marker<T>[] = drafts.map((d, i) => ({ n: i + 1, tone: tone(d), field: d.field, change: d.change, issues: d.issues, fixes: d.fixes, placed: true }));
  for (const issue of unplaced) markers.push({ n: markers.length + 1, tone: "problem", field: issue.field ?? null, change: null, issues: [issue], fixes: [], placed: false });
  if (leftoverFixes.length) markers.push({ n: markers.length + 1, tone: "fixed", field: null, change: null, issues: [], fixes: leftoverFixes, placed: false });

  // 5. Split segments at problem boundaries, tag them with item numbers, then attach pins.
  const numberOf = new Map(drafts.map((d, i) => [d, i + 1]));
  const fields: RenderField[] = diffs.map((d, fieldIdx) => {
    const own = spans.filter((s) => s.fieldIdx === fieldIdx);
    const cuts = own.map((s) => s.span);
    const refsFor = (p: Piece, a: number, b: number): number[] | undefined => {
      const ns = new Set<number>();
      if (p.changeId !== undefined) ns.add(numberOf.get(changes.get(p.changeId)!)!);
      if (p.kind !== "delete") for (const s of own) if (a >= s.span[0] && b <= s.span[1]) ns.add(numberOf.get(s.owner)!);
      return ns.size ? [...ns].sort((x, y) => x - y) : undefined;
    };
    let list: Piece[] = [];
    for (const p of pieces[fieldIdx]) {
      if (p.kind === "delete") { list.push({ ...p, refs: refsFor(p, p.start, p.start) }); continue; }
      const bounds = new Set([p.start, p.start + p.text.length]);
      for (const [a, b] of cuts) for (const x of [a, b]) if (x > p.start && x < p.start + p.text.length) bounds.add(x);
      const sorted = [...bounds].sort((a, b) => a - b);
      for (let i = 0; i < sorted.length - 1; i++) {
        const [a, b] = [sorted[i], sorted[i + 1]];
        list.push({ ...p, start: a, text: p.text.slice(a - p.start, b - p.start), problem: cuts.some(([x, y]) => a >= x && b <= y), refs: refsFor(p, a, b) });
      }
    }
    // Keep marks tight: spaces at the edge of a split mark become plain text.
    list = list.flatMap((p) => {
      if (p.kind === "equal") return [p];
      const lead = p.text.match(/^\s*/)![0];
      const trail = p.text.slice(lead.length).match(/\s*$/)![0];
      const core = p.text.slice(lead.length, p.text.length - trail.length);
      const out: Piece[] = [];
      const edgeRefs = p.problem ? p.refs : undefined;
      if (lead) out.push({ kind: "equal", text: lead, start: p.start, problem: p.problem, refs: edgeRefs });
      if (core) out.push({ ...p, text: core, start: p.start + lead.length });
      if (trail) out.push({ kind: "equal", text: trail, start: p.start + lead.length + core.length, problem: p.problem, refs: edgeRefs });
      return out;
    });
    for (const m of markers.filter((m) => m.placed)) {
      const draft = drafts[m.n - 1];
      if (draft.fieldIdx !== fieldIdx) continue;
      const target = m.change
        ? list.filter((p) => p.changeId === m.change!.id).at(-1)
        : list.filter((p) => p.kind !== "delete" && p.start < draft.span![1] && p.start + p.text.length > draft.span![0]).at(-1);
      if (target) target.pin = { n: m.n, tone: m.tone };
    }
    const merged: Piece[] = [];
    for (const p of list) {
      const last = merged.at(-1);
      if (last && !last.pin && last.kind === p.kind && last.problem === p.problem && last.changeId === p.changeId && String(last.refs) === String(p.refs)) {
        last.text += p.text;
        last.pin = p.pin;
      } else merged.push({ ...p });
    }
    return {
      name: d.name,
      label: d.label,
      segments: merged.map(({ kind, text, start, problem, pin, refs }) => ({ kind, text, start, problem, ...(refs ? { refs } : {}), ...(pin ? { pin } : {}) })),
    };
  });

  return { markers, fields };
}
