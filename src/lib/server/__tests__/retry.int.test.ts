import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";

const failingAi: AiChecker = async () => ({ status: "failed", findings: [], dropped: 0, model: "fake", error: "The AI check could not run." });
const workingAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });
// "$203/month" with no APR or term: one rule-check issue.
const fields = [{ name: "headline", label: "Headline", text: "Borrow $10,000 for just $203/month. Apply today!" }];

describe("retrying a failed AI check", () => {
  beforeEach(async () => { await repo.resetDemo({ seed: false }); });

  it("shows each issue once, from the latest check only", async () => {
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "display_banner", submitterName: "Dana Lee",
      submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields }, { ai: failingAi });
    const before = await repo.getReview(id);
    expect(before.check?.status).toBe("failed");
    expect(before.issues.map((i) => i.ruleId)).toEqual(["regz_closed_end_triggers"]);

    await repo.runChecksForVersion(before.version.id, workingAi);
    const after = await repo.getReview(id);
    expect(after.check?.status).toBe("done");
    expect(after.issues.map((i) => i.ruleId)).toEqual(["regz_closed_end_triggers"]);
    expect((await repo.getQueue()).find((q) => q.id === id)?.problems).toBe(1);
  });

  it("keeps a dismissal the reviewer made before the retry", async () => {
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "display_banner", submitterName: "Dana Lee",
      submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields }, { ai: failingAi });
    const before = await repo.getReview(id);
    await repo.dismissIssue(before.issues[0].id, { reviewer: "Alex Kim", reason: "Term is in the landing page" });
    await repo.runChecksForVersion(before.version.id, workingAi);
    const after = await repo.getReview(id);
    expect(after.issues).toHaveLength(1);
    expect(after.issues[0]).toMatchObject({ reviewStatus: "dismissed", reviewerNote: "Term is in the landing page" });
    await expect(repo.approve(id, { reviewer: "Alex Kim" })).resolves.toBeUndefined();
  });
});
