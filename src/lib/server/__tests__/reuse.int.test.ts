import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import type { AiChecker } from "../checks";

const noAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });
const article = (body: string) => [{ name: "title", label: "Title", text: "Personal loans" }, { name: "disclosure", label: "Disclosure", text: "" }, { name: "body", label: "Article", text: body }];
const banner = (text: string) => [{ name: "headline", label: "Headline", text }, { name: "fine_print", label: "Fine print", text: "*Subject to credit approval." }];
const approvedAd = async (fields: { name: string; label: string; text: string }[], channel: "affiliate_article" | "display_banner") => {
  const id = await repo.createAd({ title: "Source", product: "personal_loan", channel, submitterName: "Dana Lee", submitterOrg: "ClearPath Marketing", submitterKind: "marketing", fields }, { ai: noAi });
  await repo.approve(id, { reviewer: "Alex Kim" });
  return id;
};
const affiliateCopy = (sourceAdId: number, fields: { name: string; label: string; text: string }[], channel: "affiliate_article" | "display_banner") =>
  repo.createAd({ title: "Copy", product: "personal_loan", channel, submitterName: "Jordan Park", submitterOrg: "LoanBlog", submitterKind: "affiliate", sourceAdId, fields }, { ai: noAi });

describe("reusing an approved ad", () => {
  beforeEach(async () => { await repo.resetDemo({ seed: false }); });

  it("doesn't auto-approve an affiliate article that copies a ClearPath-written article: the paid relationship is new context", async () => {
    const body = "ClearPath personal loans run from $2,000 to $50,000, with APRs from 7.99% to 35.99%.";
    const src = await approvedAd(article(body), "affiliate_article");
    const copy = await affiliateCopy(src, article(body), "affiliate_article");
    expect((await repo.getReview(copy)).ad.status).toBe("in_review");
  });

  it("still auto-approves an affiliate's exact copy of a banner", async () => {
    const f = banner("Personal loans from $2,000 to $50,000. APR 7.99%–35.99%.");
    const src = await approvedAd(f, "display_banner");
    const copy = await affiliateCopy(src, f, "display_banner");
    expect((await repo.getReview(copy)).approval?.kind).toBe("exact_reuse");
  });

  it("reviews a mostly rewritten adaptation as a new ad instead of a list of changes", async () => {
    const src = await approvedAd(banner("Personal loans from $2,000 to $50,000. APR 7.99%–35.99%."), "display_banner");
    const copy = await affiliateCopy(src, banner("Need cash for a wedding, a car or a move? Our partner can help you check your rate."), "display_banner");
    const r = await repo.getReview(copy);
    expect(r.base).toBeNull();
    expect(r.unrelatedSource).toMatchObject({ title: "Source" });
    expect(r.similarity).toBeLessThan(0.5);
    expect((await repo.getQueue()).find((q) => q.id === copy)?.baseKind).toBeNull();
  });
});
