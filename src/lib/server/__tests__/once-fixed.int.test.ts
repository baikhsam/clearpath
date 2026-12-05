import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";
import { applyFixes } from "@/lib/domain/fixes";

const noAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });
const v1 = [{ name: "headline", label: "Headline", text: "Personal loans with rates as low as 6.99% APR. Check your rate." }];
const make = () => repo.createAd({ title: "Rate banner", product: "personal_loan", channel: "display_banner", submitterName: "Dana Lee",
  submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields: v1 }, { ai: noAi });

describe("approve once fixed", () => {
  beforeEach(async () => { await repo.resetDemo({ seed: false }); });

  it("approves a resubmission that applies exactly the suggested fixes, credited to the reviewer", async () => {
    const id = await make();
    const r = await repo.getReview(id);
    expect(r.issues.map((i) => i.ruleId)).toEqual(["terms_apr_range"]);
    await repo.sendBack(id, { reviewer: "Alex Kim", approveOnceFixed: true });
    await repo.submitVersion(id, { by: "Dana Lee", fields: applyFixes(v1, r.issues) }, { ai: noAi });
    const after = await repo.getReview(id);
    expect(after.ad.status).toBe("approved");
    expect(after.approval).toMatchObject({ kind: "approved_once_fixed", approvedBy: "Alex Kim", versionNumber: 2 });
  });

  it("sends anything else back to the reviewer as usual", async () => {
    const id = await make();
    const r = await repo.getReview(id);
    await repo.sendBack(id, { reviewer: "Alex Kim", approveOnceFixed: true });
    const fixedPlus = applyFixes(v1, r.issues).map((f) => ({ ...f, text: f.text + " Apply today!" }));
    await repo.submitVersion(id, { by: "Dana Lee", fields: fixedPlus }, { ai: noAi });
    expect((await repo.getReview(id)).ad.status).toBe("in_review");
  });

  it("refuses when an open issue has no exact fix", async () => {
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "display_banner", submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing",
      submitterKind: "marketing", fields: [{ name: "headline", label: "Headline", text: "Just $203/month!" }] }, { ai: noAi });
    await expect(repo.sendBack(id, { reviewer: "Alex Kim", approveOnceFixed: true })).rejects.toThrow(/exact fix/);
  });
});
