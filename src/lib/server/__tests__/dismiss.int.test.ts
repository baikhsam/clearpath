import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";

const flagsBest: AiChecker = async (ad) => {
  const f = ad.fields.find((x) => x.text.includes("Best"));
  return { status: "done", dropped: 0, model: "fake", findings: f ? [{ ruleId: "misleading_other", source: "ai", severity: "must_fix", title: "Possibly misleading claim", explanation: "x", field: f.name, quote: "Best" }] : [] };
};

describe("dismissals carry over", () => {
  it("keeps an issue dismissed on the next version, so it neither shows nor blocks approval", async () => {
    await repo.resetDemo({ seed: false });
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "social_post", submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing", submitterKind: "marketing",
      fields: [{ name: "body", label: "Post", text: "Best loans. Check your rate." }] }, { ai: flagsBest });
    const v1 = await repo.getReview(id);
    await repo.dismissIssue(v1.issues[0].id, { reviewer: "Alex Kim", reason: "Puffery, fine" });
    await repo.sendBack(id, { reviewer: "Alex Kim" });
    await repo.submitVersion(id, { by: "Dana Lee", fields: [{ name: "body", label: "Post", text: "Best loans. Check your rate today." }] }, { ai: flagsBest });
    const v2 = await repo.getReview(id);
    expect(v2.issues).toHaveLength(1);
    expect(v2.issues[0]).toMatchObject({ reviewStatus: "dismissed", reviewerNote: "Dismissed on version 1: Puffery, fine" });
    expect(v2.summary.tone).toBe("good");
    await expect(repo.approve(id, { reviewer: "Alex Kim" })).resolves.toBeUndefined();
  });

  it("requires a reason, so every dismissal can be explained later", async () => {
    await repo.resetDemo({ seed: false });
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "social_post", submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing", submitterKind: "marketing",
      fields: [{ name: "body", label: "Post", text: "Best loans." }] }, { ai: flagsBest });
    const issue = (await repo.getReview(id)).issues[0];
    await expect(repo.dismissIssue(issue.id, { reviewer: "Alex Kim", reason: "  " })).rejects.toThrow(/say why/i);
    expect((await repo.getReview(id)).issues[0].reviewStatus).toBe("open");
  });
});
