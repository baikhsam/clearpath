import { isProblem, type Severity } from "./types";

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/**
 * "2 things to fix and 1 note", or just "1 note". Notes are advice, so they aren't counted as things to fix.
 * `noun` names the things to fix: "thing" for submitters, "issue" for reviewers.
 */
export function toFixText(fix: number, notes: number, noun: string): string {
  return [fix ? `${count(fix, noun)} to fix` : "", notes ? count(notes, "note") : ""].filter(Boolean).join(" and ") || "nothing to fix";
}

/** "Sent back with 2 things to fix and 1 note." */
export function sentBackText(issues: { severity: Severity }[]): string {
  const fix = issues.filter(isProblem).length;
  return `Sent back with ${toFixText(fix, issues.length - fix, "thing")}.`;
}
