import { describe, expect, it } from "vitest";
import { findQuote } from "../quotes";
import { carryIssues, summarize } from "../carry";
import { contentHash } from "../hash";
import type { AdField, Finding } from "../types";

const fields: AdField[] = [{ name: "headline", label: "Headline", text: "Borrow now. Guaranteed  approval — apply today!" }];

describe("findQuote", () => {
  it("finds a quote despite spacing, case and curly quotes", () => {
    expect(findQuote(fields, "guaranteed approval")).toEqual({ field: "headline", text: "Guaranteed  approval" });
    expect(findQuote([{ name: "a", label: "A", text: "It’s free" }], "It's free")?.field).toBe("a");
  });
  it("returns null for text that isn't in the ad", () => {
    expect(findQuote(fields, "no hidden fees")).toBeNull();
  });
  it("rejects empty quotes", () => {
    expect(findQuote(fields, "  ")).toBeNull();
  });
});

const issue = (ruleId: string, quote: string, extra: Partial<Finding> = {}): Finding => ({
  ruleId, quote, source: "rule", severity: "must_fix", title: ruleId, explanation: "", ...extra,
});

describe("carryIssues", () => {
  it("splits earlier issues into fixed and still open, and finds new ones", () => {
    const earlier = [issue("regz_closed_end_triggers", "$203/month"), issue("regz_rate_as_apr", "8.99%")];
    const now = [issue("regz_rate_as_apr", "8.99%"), issue("ftc_guarantee", "Guaranteed approval", { source: "ai" })];
    const r = carryIssues(earlier, now);
    expect(r.fixed.map((i) => i.ruleId)).toEqual(["regz_closed_end_triggers"]);
    expect(r.stillOpen.map((i) => i.ruleId)).toEqual(["regz_rate_as_apr"]);
    expect(r.added.map((i) => i.ruleId)).toEqual(["ftc_guarantee"]);
  });

  it("does not raise again what the reviewer dismissed earlier", () => {
    const earlier = [issue("misleading_other", "Fast cash", { dismissed: true })];
    const now = [issue("misleading_other", "Fast cash")];
    const r = carryIssues(earlier, now);
    expect(r.added).toEqual([]);
    expect(r.dismissedEarlier).toHaveLength(1);
  });
});

describe("summarize", () => {
  it("leads with new problems and confirms fixes", () => {
    expect(summarize({ fixed: 2, stillOpen: 0, added: 2 }, 1)).toEqual({
      lead: "2 new problems to fix.", rest: "Both issues you raised on version 1 are fixed.", tone: "bad",
    });
  });
  it("celebrates a clean resubmission", () => {
    expect(summarize({ fixed: 3, stillOpen: 0, added: 0 }, 2)).toEqual({
      lead: "All 3 issues you raised are fixed.", rest: "Nothing new to fix.", tone: "good",
    });
  });
  it("mentions issues that are still open", () => {
    expect(summarize({ fixed: 1, stillOpen: 1, added: 0 }, 1).lead).toBe("1 issue is still open.");
  });
  it("describes a first version", () => {
    expect(summarize({ fixed: 0, stillOpen: 0, added: 3 }, null)).toEqual({ lead: "3 problems to fix.", rest: "", tone: "bad" });
    expect(summarize({ fixed: 0, stillOpen: 0, added: 0 }, null)).toEqual({ lead: "No problems found.", rest: "", tone: "good" });
  });
});

describe("contentHash", () => {
  const a = { product: "personal_loan" as const, channel: "display_banner" as const, fields };
  it("is stable for the same content", () => {
    expect(contentHash(a)).toBe(contentHash({ ...a, fields: structuredClone(fields) }));
  });
  it("changes with any edit, product or channel", () => {
    expect(contentHash(a)).not.toBe(contentHash({ ...a, fields: [{ ...fields[0], text: fields[0].text + " " }] }));
    expect(contentHash(a)).not.toBe(contentHash({ ...a, product: "mortgage" }));
    expect(contentHash(a)).not.toBe(contentHash({ ...a, channel: "email" }));
  });
});
