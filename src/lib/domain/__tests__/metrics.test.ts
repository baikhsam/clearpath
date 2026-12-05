import { describe, expect, it } from "vitest";
import { throughput, type MetricsInput } from "../metrics";

const h = (n: number) => new Date(Date.UTC(2026, 11, 1) + n * 3_600_000).toISOString();

const input: MetricsInput = {
  ads: [{ id: 1, status: "approved" }, { id: 2, status: "approved" }, { id: 3, status: "approved" }, { id: 4, status: "in_review" }],
  versions: [
    { id: 10, adId: 1, submittedAt: h(0) }, { id: 11, adId: 1, submittedAt: h(10) },
    { id: 20, adId: 2, submittedAt: h(0) },
    { id: 30, adId: 3, submittedAt: h(0) }, { id: 31, adId: 3, submittedAt: h(5) },
    { id: 40, adId: 4, submittedAt: h(0) },
  ],
  events: [
    { versionId: 10, type: "sent_back", createdAt: h(4) },
    { versionId: 11, type: "approved", createdAt: h(12) },
    { versionId: 20, type: "auto_approved", createdAt: h(0) },
    { versionId: 30, type: "sent_back", createdAt: h(6) },
    { versionId: 31, type: "auto_approved", createdAt: h(5) },
  ],
  approvals: [{ adId: 1, kind: "person" }, { adId: 2, kind: "exact_reuse" }, { adId: 3, kind: "approved_once_fixed" }],
  aiIssues: [
    { reviewStatus: "open", reviewerNote: null },
    { reviewStatus: "dismissed", reviewerNote: "Puffery" },
    { reviewStatus: "dismissed", reviewerNote: "Dismissed on version 1: Puffery" },
    { reviewStatus: "open", reviewerNote: null },
  ],
};

describe("throughput", () => {
  const m = throughput(input);
  it("times only decisions a reviewer made, not automatic approvals", () => {
    // Reviewer decisions: 4h, 2h, 6h. Median 4h.
    expect(m.medianFirstDecisionMs).toBe(4 * 3_600_000);
  });
  it("counts review rounds only for ads someone reviewed, leaving out exact copies", () => {
    expect(m.roundsPerApproval).toBe(2);
  });
  it("splits automatic approvals by kind", () => {
    expect(m).toMatchObject({ approved: 3, exactCopies: 1, approvedInAdvance: 1, inReview: 1 });
  });
  it("reports the share of AI flags a reviewer dismissed, not counting carried-over dismissals", () => {
    expect(m.aiFlags).toBe(3);
    expect(m.aiDismissed).toBe(1);
  });
});
