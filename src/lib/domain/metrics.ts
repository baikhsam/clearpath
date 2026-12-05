/** The throughput measures on the Activity page, computed from the recorded history. */
export interface MetricsInput {
  ads: { id: number; status: "in_review" | "sent_back" | "approved" }[];
  versions: { id: number; adId: number; submittedAt: string }[];
  events: { versionId: number | null; type: string; createdAt: string }[];
  approvals: { adId: number; kind: "person" | "exact_reuse" | "approved_once_fixed" }[];
  /** AI findings from each version's latest check. */
  aiIssues: { reviewStatus: "open" | "dismissed"; reviewerNote: string | null }[];
}

export interface Metrics {
  /** From a version's submission to a reviewer's first decision on it. Automatic approvals don't count. */
  medianFirstDecisionMs: number | null;
  /** Versions per approved ad, for ads a reviewer actually reviewed (exact copies left out). */
  roundsPerApproval: number | null;
  approved: number;
  exactCopies: number;
  approvedInAdvance: number;
  inReview: number;
  /** AI flags raised, and how many a reviewer dismissed. Carried-over dismissals count once, where they were made. */
  aiFlags: number;
  aiDismissed: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

const CARRIED = /^Dismissed on version \d+/;

export function throughput(m: MetricsInput): Metrics {
  const decisions = new Set(["sent_back", "approved"]);
  const firstDecision: number[] = [];
  for (const v of m.versions) {
    const d = m.events.find((e) => e.versionId === v.id && decisions.has(e.type));
    if (d) firstDecision.push(Date.parse(d.createdAt) - Date.parse(v.submittedAt));
  }
  const kindOf = new Map(m.approvals.map((a) => [a.adId, a.kind]));
  const approved = m.ads.filter((a) => a.status === "approved");
  const reviewed = approved.filter((a) => kindOf.get(a.id) !== "exact_reuse");
  const rounds = reviewed.map((a) => m.versions.filter((v) => v.adId === a.id).length);
  const flags = m.aiIssues.filter((i) => !(i.reviewStatus === "dismissed" && i.reviewerNote && CARRIED.test(i.reviewerNote)));
  return {
    medianFirstDecisionMs: median(firstDecision),
    roundsPerApproval: rounds.length ? rounds.reduce((a, b) => a + b, 0) / rounds.length : null,
    approved: approved.length,
    exactCopies: approved.filter((a) => kindOf.get(a.id) === "exact_reuse").length,
    approvedInAdvance: approved.filter((a) => kindOf.get(a.id) === "approved_once_fixed").length,
    inReview: m.ads.filter((a) => a.status === "in_review").length,
    aiFlags: flags.length,
    aiDismissed: flags.filter((i) => i.reviewStatus === "dismissed").length,
  };
}
