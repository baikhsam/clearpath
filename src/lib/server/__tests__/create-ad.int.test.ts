import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import * as repo from "../repo";
import { db } from "../db";
import type { AiChecker } from "../checks";
import type { AdField } from "@/lib/domain/types";

const noAi: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "fake" });
const ad = (fields: AdField[]) => ({ title: "t", product: "personal_loan" as const, channel: "social_post" as const, submitterName: "Dana Lee",
  submitterOrg: "ClearPath Marketing", submitterKind: "marketing" as const, fields });
const countAds = async () => (await db().from("ads").select("id", { count: "exact", head: true })).count;

describe("a new ad is saved all or nothing", () => {
  beforeEach(async () => { await repo.resetDemo({ seed: false }); });

  it("saves the ad and its first version together", async () => {
    const id = await repo.createAd(ad([{ name: "body", label: "Post", text: "Loans for any purpose." }]), { ai: noAi });
    const r = await repo.getReview(id);
    expect(r.version).toMatchObject({ number: 1, fields: [{ name: "body", text: "Loans for any purpose." }] });
    expect(r.events.map((e) => e.type)).toContain("submitted");
  });

  it("leaves no ad behind when its version can't be saved", async () => {
    // The versions table only accepts an array of fields, so this version is refused.
    await expect(repo.createAd(ad({} as unknown as AdField[]), { ai: noAi })).rejects.toThrow();
    expect(await countAds()).toBe(0);
  });
});

describe("an ad without a version (half-saved by an older build) doesn't break the app", () => {
  let orphan: number;
  beforeEach(async () => {
    await repo.resetDemo({ seed: false });
    await repo.createAd(ad([{ name: "body", label: "Post", text: "Loans for any purpose." }]), { ai: noAi });
    const { data, error } = await db().from("ads").insert({ title: "half saved", product: "personal_loan", channel: "social_post",
      submitter_name: "Dana Lee", submitter_org: "ClearPath Marketing", submitter_kind: "marketing" }).select("id").single();
    if (error) throw error;
    orphan = data.id;
  });

  it("leaves it out of the queue", async () => {
    const queue = await repo.getQueue();
    expect(queue.map((q) => q.title)).toEqual(["t"]);
  });

  it("treats its review page as not found", async () => {
    await expect(repo.getReview(orphan)).rejects.toThrow(/not found/i);
  });
});
