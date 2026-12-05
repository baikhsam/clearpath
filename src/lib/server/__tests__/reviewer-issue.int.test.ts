import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";

const noAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });
const post = (text: string) => [{ name: "body", label: "Post", text }];
const reviewer = "Alex Kim";

describe("issues a reviewer raises", () => {
  let id: number;
  beforeEach(async () => {
    await repo.resetDemo({ seed: false });
    id = await repo.createAd({ title: "t", product: "personal_loan", channel: "social_post", submitterName: "Dana Lee",
      submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields: post("Loans for any purpose. Trusted by 1 million customers.") }, { ai: noAi });
  });

  it("must quote text that is really in the ad", async () => {
    await expect(repo.addReviewerIssue(id, { reviewer, title: "Unsupported claim", quote: "Trusted by 2 million", explanation: "x", severity: "must_fix" }))
      .rejects.toThrow(/isn't in the ad/);
  });

  it("appears as an open issue, blocks approval when must-fix, and goes to the submitter", async () => {
    await repo.addReviewerIssue(id, { reviewer, title: "Unsupported claim", quote: "trusted by 1 million customers", explanation: "We can't back this number up.", severity: "must_fix", replacement: "" });
    const r = await repo.getReview(id);
    expect(r.issues).toEqual([expect.objectContaining({ source: "reviewer", quote: "Trusted by 1 million customers", reviewStatus: "open", citation: reviewer, replacement: "" })]);
    expect(r.events.map((e) => e.type)).toContain("issue_added");
    await expect(repo.approve(id, { reviewer })).rejects.toThrow(/must-fix/);
    await repo.sendBack(id, { reviewer });
    const sent = (await repo.getReview(id)).events.find((e) => e.type === "sent_back");
    expect(sent?.payload.issueIds).toEqual([r.issues[0].id]);
  });

  it("takes the exact text the reviewer selected, even when the same words appear twice", async () => {
    const two = await repo.createAd({ title: "t2", product: "personal_loan", channel: "social_post", submitterName: "Dana Lee",
      submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields: post("Apply today. Rates from 7.99% APR. Apply today.") }, { ai: noAi });
    const text = "Apply today. Rates from 7.99% APR. Apply today.";
    const start = text.lastIndexOf("today");
    await repo.addReviewerIssue(two, { reviewer, title: "Urgency", quote: "today", at: { field: "body", start, end: start + 5 }, explanation: "x", severity: "should_fix", replacement: "soon" });
    const [i] = (await repo.getReview(two)).issues;
    expect(i).toMatchObject({ field: "body", quote: "APR. Apply today.", replacement: "APR. Apply soon." });
  });

  it("refuses a selection that no longer matches the ad", async () => {
    await expect(repo.addReviewerIssue(id, { reviewer, title: "x", quote: "Loans for", at: { field: "body", start: 3, end: 12 }, explanation: "x", severity: "note" }))
      .rejects.toThrow(/changed since you selected/);
    await expect(repo.addReviewerIssue(id, { reviewer, title: "x", quote: "Loans", at: { field: "fine_print", start: 0, end: 5 }, explanation: "x", severity: "note" }))
      .rejects.toThrow(/changed since you selected/);
  });

  it("refuses an exact fix that overlaps another open exact fix, so approve-once-fixed can't drop one", async () => {
    await repo.addReviewerIssue(id, { reviewer, title: "Unsupported claim", quote: "1 million customers", at: { field: "body", start: 34, end: 53 }, explanation: "x", severity: "must_fix", replacement: "customers" });
    await expect(repo.addReviewerIssue(id, { reviewer, title: "Wording", quote: "by 1 million", at: { field: "body", start: 31, end: 43 }, explanation: "x", severity: "should_fix", replacement: "by a million" }))
      .rejects.toThrow(/already has a suggested fix/);
    // Raising an issue on the same words without a fix is fine.
    await repo.addReviewerIssue(id, { reviewer, title: "Wording", quote: "by 1 million", at: { field: "body", start: 31, end: 43 }, explanation: "x", severity: "should_fix" });
    expect((await repo.getReview(id)).issues).toHaveLength(2);
  });

  it("stays open while its text is still in the ad, and counts as fixed once the text is gone", async () => {
    await repo.addReviewerIssue(id, { reviewer, title: "Unsupported claim", quote: "Trusted by 1 million customers.", explanation: "x", severity: "must_fix" });
    await repo.sendBack(id, { reviewer });
    await repo.submitVersion(id, { by: "Dana Lee", fields: post("Loans for almost any purpose. Trusted by 1 million customers.") }, { ai: noAi });
    const v2 = await repo.getReview(id);
    expect(v2.carried.stillOpen.map((i) => i.title)).toEqual(["Unsupported claim"]);

    // A retried check doesn't copy it again.
    await repo.runChecksForVersion(v2.version.id, noAi);
    expect((await repo.getReview(id)).issues).toHaveLength(1);

    await repo.sendBack(id, { reviewer });
    await repo.submitVersion(id, { by: "Dana Lee", fields: post("Loans for almost any purpose.") }, { ai: noAi });
    const v3 = await repo.getReview(id);
    expect(v3.carried.fixed.map((i) => i.title)).toEqual(["Unsupported claim"]);
    expect(v3.issues).toHaveLength(0);
  });
});
