import { plural } from "./format";

/** Plain-language history lines: "<actor> <text>". */
export const EVENT_TEXT: Record<string, (p: Record<string, unknown>) => string> = {
  submitted: () => "submitted version 1",
  resubmitted: () => "resubmitted",
  check_finished: (p) => `checked it: ${plural(Number(p.issues ?? 0), "issue")} found`,
  check_failed: (p) => `couldn't finish the AI check${p.error ? `: ${p.error}` : ""}`,
  sent_back: (p) => `sent it back${p.approveOnceFixed ? ", approved once fixed" : ""}${p.note ? `: “${p.note}”` : ""}`,
  issue_added: (p) => `raised an issue: “${p.title}”`,
  issue_dismissed: (p) => `dismissed “${p.title}”${p.reason ? `: ${p.reason}` : ""}`,
  issue_restored: (p) => `restored “${p.title}”`,
  approved: (p) => `approved it${p.reason ? `: ${p.reason}` : ""}`,
  auto_approved: (p) => `approved it automatically. ${String(p.reason ?? "")}`,
};

export const eventText = (type: string, payload: Record<string, unknown>) => (EVENT_TEXT[type] ?? (() => type))(payload);
