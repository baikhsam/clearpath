import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";

const noAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });

describe("two reviewers acting at once", () => {
  it("lets only one decision through", async () => {
    await repo.resetDemo({ seed: false });
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "social_post", submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing",
      submitterKind: "marketing", fields: [{ name: "body", label: "Post", text: "Check your rate with ClearPath." }] }, { ai: noAi });
    const results = await Promise.allSettled([
      repo.approve(id, { reviewer: "Alex Kim" }),
      repo.sendBack(id, { reviewer: "Sam Rivera" }),
      repo.approve(id, { reviewer: "Sam Rivera" }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const r = await repo.getReview(id);
    const decisions = r.events.filter((e) => e.type === "approved" || e.type === "sent_back");
    expect(decisions).toHaveLength(1);
    expect(r.ad.status).toBe(decisions[0].type === "approved" ? "approved" : "sent_back");
  });
});
