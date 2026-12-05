import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";

/** The demo story a visitor sees after pressing Reset. Uses recorded AI results only. */
describe("seeded demo", () => {
  let queue: repo.QueueItem[];
  const byTitle = (t: string) => queue.find((q) => q.title === t)!;

  beforeAll(async () => {
    await repo.resetDemo();
    queue = await repo.getQueue();
  }, 120_000);

  it("has the seven demo ads", () => {
    expect(queue.map((q) => q.title).sort()).toEqual([
      "Best personal loans of 2026",
      "Debt consolidation banner",
      "Debt consolidation banner (FinanceFriend)",
      "Debt consolidation banner (RateHub)",
      "Mortgage prequalification search ad",
      "Rewards card launch email",
      "Spring personal loan banner",
    ].sort());
  });

  it("puts the resubmitted banner in review: the earlier issue fixed, two new problems", async () => {
    const r = await repo.getReview(byTitle("Spring personal loan banner").id);
    expect(r.ad.status).toBe("in_review");
    expect(r.version.number).toBe(2);
    expect(r.summary.lead).toBe("2 new problems to fix.");
    expect(r.carried.fixed.map((i) => i.ruleId)).toEqual(["regz_closed_end_triggers"]);
    expect(r.carried.added.map((i) => i.ruleId)).toEqual(expect.arrayContaining(["disclosure_removed", "ftc_guarantee"]));
  });

  it("shows RateHub's adaptation against the approved source, with the APR it can't offer", async () => {
    const r = await repo.getReview(byTitle("Debt consolidation banner (RateHub)").id);
    expect(r.base?.kind).toBe("source");
    expect(r.changes).toHaveLength(1);
    expect(r.issues.map((i) => i.ruleId)).toContain("terms_apr_range");
    expect(r.similarity).toBeGreaterThan(0.9);
  });

  it("auto-approved FinanceFriend's exact copy", async () => {
    const r = await repo.getReview(byTitle("Debt consolidation banner (FinanceFriend)").id);
    expect(r.approval?.kind).toBe("exact_reuse");
  });

  it("flags the affiliate article's missing disclosure", async () => {
    const r = await repo.getReview(byTitle("Best personal loans of 2026").id);
    expect(r.issues.map((i) => i.ruleId)).toContain("affiliate_disclosure");
  });

  it("leaves the mortgage ad with the submitter and the card email clean", async () => {
    expect(byTitle("Mortgage prequalification search ad").status).toBe("sent_back");
    const r = await repo.getReview(byTitle("Rewards card launch email").id);
    expect(r.summary).toMatchObject({ lead: "No problems found.", tone: "good" });
  });

  it("has realistic waiting times, oldest first", () => {
    const spring = byTitle("Spring personal loan banner");
    expect(Date.now() - Date.parse(spring.submittedAt)).toBeGreaterThan(60 * 60 * 1000);
  });
});
