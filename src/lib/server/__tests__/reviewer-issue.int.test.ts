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
