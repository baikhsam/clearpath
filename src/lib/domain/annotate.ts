import { countQuote } from "./quotes";
import type { RenderSegment } from "./markers";
import type { AdField, Finding } from "./types";

/** A selection boundary: a character position in one field's current text. */
export interface FieldPos { field: string; pos: number }
export interface FieldRange { field: string; start: number; end: number; quote: string }

/** Letters, digits, and the symbols that belong to amounts like $10,000 or 21.24%. */
function isWordChar(text: string, i: number): boolean {
  const c = text[i];
  if (c === undefined) return false;
  if (/[\p{L}\p{N}$%'’]/u.test(c)) return true;
  // 7.99 and 10,000: a point or comma between digits is part of the number.
  return (c === "." || c === ",") && /\d/.test(text[i - 1] ?? "") && /\d/.test(text[i + 1] ?? "");
}

/**
 * Turns two selection boundaries into a range in one field, the way a word processor does:
 * a boundary inside a word grows to the whole word, and spaces at the edges are dropped.
 * A selection that runs past its field is clipped to that field.
 */
export function toFieldRange(fields: AdField[], a: FieldPos | null, b: FieldPos | null): FieldRange | null {
  if (!a) return null;
  const field = fields.find((f) => f.name === a.field);
  if (!field) return null;
  const text = field.text;
  const clamp = (n: number) => Math.max(0, Math.min(text.length, n));
  let start = clamp(a.pos);
  let end = b && b.field === a.field ? clamp(b.pos) : text.length;
  if (start > end) [start, end] = [end, start];
  if (start === end) return null;

  while (start > 0 && isWordChar(text, start - 1) && isWordChar(text, start)) start--;
  while (end < text.length && isWordChar(text, end - 1) && isWordChar(text, end)) end++;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start === end) return null;
  return { field: field.name, start, end, quote: text.slice(start, end) };
}

/**
 * The quote and fix to store for a range the reviewer picked. Quotes are found again by searching the ad,
 * so a quote that appears more than once grows by neighboring words until it's unique; the replacement
 * gets the same neighbors, so applying it still changes only what was selected.
 */
export function anchorIssue(
  fields: AdField[],
  at: { field: string; start: number; end: number },
  replacement?: string,
): { field: string; quote: string; replacement?: string } {
  const text = fields.find((f) => f.name === at.field)?.text ?? "";
  let [start, end] = [at.start, at.end];
  const unique = () => countQuote(fields, text.slice(start, end)) <= 1;
  while (!unique() && (start > 0 || end < text.length)) {
    if (end < text.length) {
      while (end < text.length && /\s/.test(text[end])) end++;
      while (end < text.length && !/\s/.test(text[end])) end++;
    } else {
      while (start > 0 && /\s/.test(text[start - 1])) start--;
      while (start > 0 && !/\s/.test(text[start - 1])) start--;
    }
  }
  const out: { field: string; quote: string; replacement?: string } = { field: at.field, quote: text.slice(start, end) };
  if (replacement !== undefined) out.replacement = text.slice(start, at.start) + replacement + text.slice(at.end, end);
  return out;
}

/** An open issue whose exact fix touches the same text, so applying both fixes would drop one. */
export function findFixConflict<T extends Finding>(fields: AdField[], open: T[], next: { field: string; quote: string }): T | null {
  const text = fields.find((f) => f.name === next.field)?.text ?? "";
  const s = text.indexOf(next.quote);
  if (s === -1) return null;
  const e = s + next.quote.length;
  for (const i of open) {
    if (i.replacement === undefined || !i.quote || i.quoteInPrevious || i.field !== next.field) continue;
    const a = text.indexOf(i.quote);
    if (a !== -1 && a < e && s < a + i.quote.length) return i;
  }
  return null;
}

/**
 * Draws the reviewer's unsaved draft into a field's segments: the selected text is marked, and for a
 * suggested edit it's marked as removed with the new words added right after it. Deletions from the
 * submitter's own changes aren't current text, so they're left alone.
 */
export function overlayDraft(segments: RenderSegment[], draft: { start: number; end: number; replacement?: string }): RenderSegment[] {
  const { start, end, replacement } = draft;
  const mark = replacement === undefined ? "selected" : "removed";
  const out: RenderSegment[] = [];
  let lastInside = -1;
  for (const s of segments) {
    const a = s.start, b = s.start + s.text.length;
    if (s.kind === "delete" || b <= start || a >= end) { out.push(s); continue; }
    const cuts = [a, Math.max(a, start), Math.min(b, end), b].filter((x, i, xs) => i === 0 || x > xs[i - 1]);
    for (let i = 0; i < cuts.length - 1; i++) {
      const [x, y] = [cuts[i], cuts[i + 1]];
      const part: RenderSegment = { ...s, text: s.text.slice(x - a, y - a), start: x };
      if (y < b) delete part.pin;
      if (x >= start && y <= end) { part.suggest = mark; lastInside = out.length; }
      out.push(part);
    }
  }
  if (replacement && lastInside !== -1) out.splice(lastInside + 1, 0, { kind: "equal", text: replacement, start: end, problem: false, suggest: "added" });
  return out;
}
