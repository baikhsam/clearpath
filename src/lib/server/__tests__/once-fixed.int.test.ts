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

  it("refuses when the fixed text would still break a rule", async () => {
    // The AI's fix removes the APR and term, so the payment needs disclosures again.
    const cutsTerms: AiChecker = async (ad) => ({ status: "done", dropped: 0, model: "fake", findings: [{ ruleId: "misleading_other", source: "ai", severity: "must_fix",
      title: "Possibly misleading claim", explanation: "x", field: "headline", quote: "for 60 months at 7.99% APR. Lowest rates anywhere", replacement: "",
      citation: "FTC Act §5" }].filter(() => ad.fields[0].text.includes("Lowest")) as never });
    const id = await repo.createAd({ title: "t", product: "personal_loan", channel: "display_banner", submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing",
      submitterKind: "marketing", fields: [{ name: "headline", label: "Headline", text: "Borrow $10,000 for $203/month for 60 months at 7.99% APR. Lowest rates anywhere!" }] }, { ai: cutsTerms });
    await expect(repo.sendBack(id, { reviewer: "Alex Kim", approveOnceFixed: true })).rejects.toThrow(/would still fail/);
    expect((await repo.getReview(id)).ad.status).toBe("in_review");
  });

  it("refuses when the text the reviewer was shown is not the text it would approve", async () => {
    const id = await make();
    await expect(repo.sendBack(id, { reviewer: "Alex Kim", approveOnceFixed: true, shownHash: "stale" })).rejects.toThrow(/changed since/);
    expect((await repo.getReview(id)).ad.status).toBe("in_review");
  });
});
