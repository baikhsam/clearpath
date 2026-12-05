import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";
import type { AdField } from "@/lib/domain/types";

/** Stand-in for Claude: flags "Guaranteed approval" and nothing else. */
const fakeAi: AiChecker = async (ad) => {
  const f = ad.fields.find((x) => /guaranteed approval/i.test(x.text));
  return {
    status: "done", dropped: 0, model: "fake",
    findings: f ? [{ ruleId: "ftc_guarantee", source: "ai", severity: "must_fix", title: "Promises approval", explanation: "Not everyone is approved.", suggestion: "Remove it.", field: f.name, quote: "Guaranteed approval", citation: "FTC Act §5" }] : [],
  };
};

const v1: AdField[] = [
  { name: "headline", label: "Headline", text: "Borrow $10,000 for just $203/month. Apply today!" },
  { name: "fine_print", label: "Fine print", text: "*Subject to credit approval." },
];
const v2: AdField[] = [
  { name: "headline", label: "Headline", text: "Borrow $10,000 for just $203/month for 60 months at 7.99% APR. Guaranteed approval — Apply today!" },
  { name: "fine_print", label: "Fine print", text: "" },
];
const v3: AdField[] = [
  { name: "headline", label: "Headline", text: "Borrow $10,000 for just $203/month for 60 months at 7.99% APR. Check your rate in 2 minutes." },
  { name: "fine_print", label: "Fine print", text: "*Subject to credit approval." },
];
const reviewer = "Alex Kim";

describe("review lifecycle", () => {
  let adId: number;
  beforeAll(async () => { await repo.resetDemo({ seed: false }); });

  it("creates version 1, checks it and lists it in the queue", async () => {
    adId = await repo.createAd({
      title: "Spring personal loan banner", product: "personal_loan", channel: "display_banner",
      submitterName: "Dana Lee", submitterOrg: "Marketing", submitterKind: "marketing", fields: v1,
    }, { ai: fakeAi });
    const review = await repo.getReview(adId);
    expect(review.version.number).toBe(1);
    expect(review.check?.status).toBe("done");
    expect(review.issues.map((i) => i.ruleId)).toContain("regz_closed_end_triggers");
    expect(review.summary.lead).toBe("1 problem to fix.");
    const queue = await repo.getQueue();
    expect(queue.find((q) => q.id === adId)).toMatchObject({ status: "in_review", versionNumber: 1, problems: 1 });
  });

  it("refuses to approve while a must-fix issue is open", async () => {
    await expect(repo.approve(adId, { reviewer })).rejects.toThrow(/must-fix/i);
  });

  it("sends back with a note and records it in the history", async () => {
    await repo.sendBack(adId, { reviewer, note: "Add the APR and term." });
    const review = await repo.getReview(adId);
    expect(review.ad.status).toBe("sent_back");
    expect(review.events.map((e) => e.type)).toEqual(["submitted", "check_finished", "sent_back"]);
  });

  it("shows only what changed on version 2: one fix, two new problems", async () => {
    await repo.submitVersion(adId, { fields: v2, by: "Dana Lee" }, { ai: fakeAi });
    const review = await repo.getReview(adId);
    expect(review.version.number).toBe(2);
    expect(review.base?.number).toBe(1);
    expect(review.changes.map((c) => c.inserted || c.deleted)).toEqual([
      "for 60 months at 7.99% APR", "Guaranteed approval —", "*Subject to credit approval.",
    ]);
    expect(review.carried.fixed.map((i) => i.ruleId)).toEqual(["regz_closed_end_triggers"]);
    expect(review.carried.added.map((i) => i.ruleId).sort()).toEqual(["disclosure_removed", "ftc_guarantee"]);
    expect(review.summary).toMatchObject({ lead: "2 new problems to fix.", rest: "The issue you raised on version 1 is fixed." });
  });

  it("lets the reviewer dismiss an issue, and approves a clean version 3", async () => {
    await repo.sendBack(adId, { reviewer });
    await repo.submitVersion(adId, { fields: v3, by: "Dana Lee" }, { ai: fakeAi });
    const review = await repo.getReview(adId);
    expect(review.summary.tone).toBe("good");
    await repo.approve(adId, { reviewer });
    const after = await repo.getReview(adId);
    expect(after.ad.status).toBe("approved");
    expect(after.approval).toMatchObject({ kind: "person", approvedBy: reviewer, versionNumber: 3 });
  });

  it("refuses an approval that doesn't name a person", async () => {
    const other = await repo.createAd({
      title: "x", product: "personal_loan", channel: "display_banner",
      submitterName: "Dana Lee", submitterOrg: "Marketing", submitterKind: "marketing",
      fields: [{ name: "headline", label: "Headline", text: "Check your rate with ClearPath." }],
    }, { ai: fakeAi });
    await expect(repo.approve(other, { reviewer: "AI" })).rejects.toThrow();
  });

  it("auto-approves an affiliate's exact copy of an approved ad, crediting the original approver", async () => {
    const copy = await repo.createAd({
      title: "Spring banner (LoanBlog)", product: "personal_loan", channel: "display_banner",
      submitterName: "LoanBlog", submitterOrg: "LoanBlog", submitterKind: "affiliate", sourceAdId: adId, fields: v3,
    }, { ai: fakeAi });
    const review = await repo.getReview(copy);
    expect(review.ad.status).toBe("approved");
    expect(review.approval).toMatchObject({ kind: "exact_reuse", approvedBy: reviewer });
  });

  it("compares an affiliate's edited copy against the approved source", async () => {
    const edited = v3.map((f) => f.name === "headline" ? { ...f, text: f.text.replace("7.99%", "6.99%") } : f);
    const copy = await repo.createAd({
      title: "Spring banner (RateHub)", product: "personal_loan", channel: "display_banner",
      submitterName: "RateHub", submitterOrg: "RateHub", submitterKind: "affiliate", sourceAdId: adId, fields: edited,
    }, { ai: fakeAi });
    const review = await repo.getReview(copy);
    expect(review.ad.status).toBe("in_review");
    expect(review.base).toMatchObject({ kind: "source", number: 3 });
    expect(review.changes).toEqual([expect.objectContaining({ inserted: "6.99%", deleted: "7.99%" })]);
    expect(review.issues.map((i) => i.ruleId)).toContain("terms_apr_range");
  });
});
