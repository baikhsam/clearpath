import { isProblem, type Severity } from "./types";

/** "Sent back with 2 things to fix and 1 note." Notes are advice, so they aren't counted as things to fix. */
export function sentBackText(issues: { severity: Severity }[]): string {
  const fix = issues.filter(isProblem).length, notes = issues.length - fix;
  const parts = [
    fix ? `${fix} ${fix === 1 ? "thing" : "things"} to fix` : "",
    notes ? `${notes} ${notes === 1 ? "note" : "notes"}` : "",
  ].filter(Boolean);
  return `Sent back with ${parts.join(" and ") || "no issues"}.`;
}
