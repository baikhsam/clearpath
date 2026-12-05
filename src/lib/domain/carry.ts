import { quotesMatch } from "./quotes";
import type { Finding } from "./types";

export interface Carried<T extends Finding> {
  /** Earlier issues that no longer appear. */
  fixed: T[];
  /** Earlier issues that still appear. */
  stillOpen: T[];
  /** Issues in this version that weren't raised before. */
  added: T[];
  /** Issues in this version the reviewer already dismissed earlier. Not raised again. */
  dismissedEarlier: T[];
}

const same = (a: Finding, b: Finding) =>
  a.ruleId === b.ruleId && (quotesMatch(a.quote, b.quote) || (!a.quote && !b.quote && a.field === b.field));

/** Compares the issues raised on the previous version with the ones found now. */
export function carryIssues<T extends Finding>(earlier: T[], now: T[]): Carried<T> {
  const result: Carried<T> = { fixed: [], stillOpen: [], added: [], dismissedEarlier: [] };
  const matched = new Set<T>();
  for (const e of earlier) {
    const m = now.find((n) => !matched.has(n) && same(e, n));
    if (m) matched.add(m);
    if (e.dismissed) {
      if (m) result.dismissedEarlier.push(m);
    } else if (m) {
      result.stillOpen.push(m);
    } else {
      result.fixed.push(e);
    }
  }
  for (const n of now) if (!matched.has(n)) result.added.push(n);
  return result;
}

export interface Summary {
  lead: string;
  rest: string;
  tone: "good" | "bad";
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The one-sentence verdict at the top of a review. `previousNumber` null means a first version. */
export function summarize(c: { fixed: number; stillOpen: number; added: number }, previousNumber: number | null): Summary {
  if (previousNumber === null) {
    return c.added > 0
      ? { lead: `${plural(c.added, "problem", "problems")} to fix.`, rest: "", tone: "bad" }
      : { lead: "No problems found.", rest: "", tone: "good" };
  }
  const raised = c.fixed + c.stillOpen;
  const fixedText =
    raised === 0 ? "" :
    c.stillOpen === 0 ? (c.fixed === 1 ? `The issue you raised on version ${previousNumber} is fixed.` : c.fixed === 2 ? `Both issues you raised on version ${previousNumber} are fixed.` : `All ${c.fixed} issues you raised on version ${previousNumber} are fixed.`) :
    `${c.fixed} of ${raised} issues you raised are fixed.`;

  if (c.added > 0) return { lead: `${plural(c.added, "new problem", "new problems")} to fix.`, rest: fixedText, tone: "bad" };
  if (c.stillOpen > 0) {
    return { lead: `${c.stillOpen === 1 ? "1 issue is" : `${c.stillOpen} issues are`} still open.`, rest: c.fixed ? `${c.fixed} fixed.` : "", tone: "bad" };
  }
  if (c.fixed > 0) {
    const lead = c.fixed === 1 ? "The issue you raised is fixed." : c.fixed === 2 ? "Both issues you raised are fixed." : `All ${c.fixed} issues you raised are fixed.`;
    return { lead, rest: "Nothing new to fix.", tone: "good" };
  }
  return { lead: "No problems found.", rest: "", tone: "good" };
}
