import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "@/lib/server/repo";

/** Smoke test against a running app (pnpm dev). Resets the demo first. */
const BASE = process.env.APP_URL ?? "http://localhost:3123";
const html = async (path: string) => {
  const res = await fetch(BASE + path, { redirect: "manual" });
  return { status: res.status, text: (await res.text()).replace(/<!-- -->/g, "") };
};

let ids: Record<string, number>;
beforeAll(async () => {
  await repo.resetDemo();
  ids = Object.fromEntries((await repo.getQueue()).map((q) => [q.title, q.id]));
}, 120_000);

describe("queue", () => {
  it("lists ads that need the reviewer, with what needs attention", async () => {
    const { status, text } = await html("/");
    expect(status).toBe(200);
    expect(text).toContain("Review queue");
    expect(text).toContain("Spring personal loan banner");
    expect(text).toContain("2 new problems");
    expect(text).toContain("1 change from the approved ad");
    expect(text).not.toContain("Mortgage prequalification search ad");
  });
  it("has a tab for ads waiting on submitters", async () => {
    const { text } = await html("/?tab=waiting");
    expect(text).toContain("Mortgage prequalification search ad");
  });
  it("has a tab for approved ads, saying how each was approved", async () => {
    const { text } = await html("/?tab=approved");
    expect(text).toContain("Exact copy, approved automatically");
  });
});

describe("review", () => {
  it("shows a resubmission as changes with numbered problems", async () => {
    const { status, text } = await html(`/review/${ids["Spring personal loan banner"]}`);
    expect(status).toBe(200);
    expect(text).toContain("2 new problems to fix.");
    expect(text).toContain("Changes since");
    expect(text).toContain("<del>*Subject to credit approval.</del>");
    expect(text).toContain('<mark class="prob">Guaranteed approval</mark>');
    expect(text).toContain("Send back with 2 issues");
    expect(text).toContain("Approve is off while 2 must-fix issues are open.");
  });
  it("compares an affiliate copy with the approved ad", async () => {
    const { text } = await html(`/review/${ids["Debt consolidation banner (RateHub)"]}`);
    expect(text).toContain("Changes from the approved ad");
    expect(text).toContain("<del>7.99%</del>");
    expect(text).toContain("Approve once these fixes are applied");
  });
  it("shows a clean ad as ready to approve", async () => {
    const { text } = await html(`/review/${ids["Rewards card launch email"]}`);
    expect(text).toContain("No problems found.");
    expect(text).toContain("Approve version 1");
  });
});

describe("submitter", () => {
  it("lists a submitter's ads with plain statuses", async () => {
    const { status, text } = await html("/my/priya");
    expect(status).toBe(200);
    expect(text).toContain("Mortgage prequalification search ad");
    expect(text).toContain("Sent back to you");
  });
  it("shows what to fix, with a suggestion that can be applied", async () => {
    const { text } = await html(`/my/priya/ads/${ids["Mortgage prequalification search ad"]}`);
    expect(text).toContain("Apply suggestion");
    expect(text).toContain("Resubmit as version 2");
    expect(text).toContain("approved this in advance");
  });
  it("has a form to submit a new ad", async () => {
    const { status, text } = await html("/my/dana/new");
    expect(status).toBe(200);
    expect(text).toContain("Submit for review");
  });
});

describe("export and activity", () => {
  it("exports the queue as a spreadsheet", async () => {
    const res = await fetch(BASE + "/export.csv");
    expect(res.headers.get("content-type")).toContain("text/csv");
    const text = await res.text();
    expect(text.split("\r\n")[0]).toBe("ID,Ad,Product,Format,Submitted by,Organization,Status,Version,Since,Open issues,Approved by,How approved");
    expect(text).toContain("Spring personal loan banner");
  });
  it("shows recent activity across all ads, with timings", async () => {
    const { status, text } = await html("/history");
    expect(status).toBe(200);
    expect(text).toContain("Activity");
    expect(text).toContain("approved it");
    expect(text).toContain("Review rounds per approved ad");
    expect(text).toContain("AI flags dismissed");
    // Seed: 2 approved, one of them an exact copy (FinanceFriend). The mortgage ad is still with Priya.
    expect(text).toContain("1 exact copy, 0 approved in advance once fixed.");
  });
});
