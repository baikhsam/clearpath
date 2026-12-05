import { describe, expect, it } from "vitest";
import { anchorIssue, findFixConflict, overlayDraft, toFieldRange } from "../annotate";
import type { RenderSegment } from "../markers";
import type { AdField, Finding } from "../types";

const f = (name: string, text: string): AdField => ({ name, label: name, text });
const ad = [f("subject", "Earn 3% back. No fee."), f("body", "No hidden fees. Earn 3% back on groceries, no fee ever."), f("fine_print", "Rates from 21.24% APR.")];
const body = ad[1].text;
const at = (s: string, text = body) => text.indexOf(s);

describe("toFieldRange: a selection in the ad becomes a range in one field", () => {
  it("keeps a selection that already covers whole words", () => {
    const s = at("hidden fees");
    expect(toFieldRange(ad, { field: "body", pos: s }, { field: "body", pos: s + 11 })).toEqual({ field: "body", start: s, end: s + 11, quote: "hidden fees" });
  });

  it("grows a sloppy drag to whole words, like a double-click", () => {
    const s = at("idden fe");
    expect(toFieldRange(ad, { field: "body", pos: s }, { field: "body", pos: s + 8 })?.quote).toBe("hidden fees");
  });

  it("treats numbers like 21.24% and $10,000 as one word", () => {
    const fp = ad[2].text;
    const s = fp.indexOf("1.2");
    expect(toFieldRange(ad, { field: "fine_print", pos: s }, { field: "fine_print", pos: s + 3 })?.quote).toBe("21.24%");
  });

  it("keeps punctuation the reviewer chose to include, but trims spaces at the edges", () => {
    const s = at("groceries");
    expect(toFieldRange(ad, { field: "body", pos: s - 1 }, { field: "body", pos: s + 11 })?.quote).toBe("groceries,");
  });

  it("accepts boundaries in either order", () => {
    const s = at("hidden");
    expect(toFieldRange(ad, { field: "body", pos: s + 6 }, { field: "body", pos: s })?.quote).toBe("hidden");
  });

  it("clips a selection that runs into the next field to the end of the first field", () => {
    const s = at("ever.");
    expect(toFieldRange(ad, { field: "body", pos: s }, { field: "fine_print", pos: 5 })).toEqual({ field: "body", start: s, end: body.length, quote: "ever." });
  });

  it("clips a selection that ends past the ad (no end boundary) to the end of the field", () => {
    expect(toFieldRange(ad, { field: "fine_print", pos: 0 }, null)?.quote).toBe("Rates from 21.24% APR.");
  });

  it("returns null for an empty or whitespace-only selection, or an unknown field", () => {
    const s = at(" Earn");
    expect(toFieldRange(ad, { field: "body", pos: s }, { field: "body", pos: s })).toBeNull();
    expect(toFieldRange(ad, { field: "body", pos: s }, { field: "body", pos: s + 1 })).toBeNull();
    expect(toFieldRange(ad, { field: "nope", pos: 0 }, { field: "nope", pos: 3 })).toBeNull();
    expect(toFieldRange(ad, null, { field: "body", pos: 3 })).toBeNull();
  });

  it("clamps positions outside the field", () => {
    expect(toFieldRange(ad, { field: "subject", pos: -4 }, { field: "subject", pos: 999 })?.quote).toBe("Earn 3% back. No fee.");
  });
});

describe("anchorIssue: the stored quote points at exactly the text the reviewer selected", () => {
  it("keeps a quote that appears once in the ad", () => {
    const s = at("groceries");
    expect(anchorIssue(ad, { field: "body", start: s, end: s + 9 })).toEqual({ field: "body", quote: "groceries" });
  });

  it("grows a repeated quote with neighboring words until it's unique in the whole ad", () => {
    // "no fee" is in the subject and twice in the body (ignoring case); pick the second one in the body.
    const s = at("no fee ever");
    const r = anchorIssue(ad, { field: "body", start: s, end: s + 6 });
    expect(r.field).toBe("body");
    expect(r.quote).toBe("no fee ever.");
  });

  it("grows backwards when growing forward isn't enough", () => {
    const fields = [f("h", "Apply today. Apply today.")];
    const s = fields[0].text.lastIndexOf("today");
    expect(anchorIssue(fields, { field: "h", start: s, end: s + 5 }).quote).toBe("today. Apply today.");
  });

  it("wraps the replacement in the same neighboring words, so the fix still changes only the selection", () => {
    const s = at("no fee ever");
    expect(anchorIssue(ad, { field: "body", start: s, end: s + 6 }, "a $0 fee")).toEqual({ field: "body", quote: "no fee ever.", replacement: "a $0 fee ever." });
    expect(anchorIssue(ad, { field: "body", start: s, end: s + 6 }, "")).toEqual({ field: "body", quote: "no fee ever.", replacement: " ever." });
  });
});

describe("findFixConflict: two exact fixes can't touch the same text", () => {
  const open = (p: Partial<Finding>): Finding => ({ ruleId: "x", source: "ai", severity: "must_fix", title: "Earlier fix", explanation: "e", field: "body", ...p });

  it("finds an open issue whose exact fix overlaps the new quote", () => {
    const existing = open({ quote: "hidden fees", replacement: "fees" });
    expect(findFixConflict(ad, [existing], { field: "body", quote: "No hidden" })).toBe(existing);
  });

  it("ignores issues without an exact fix, in another field, or not overlapping", () => {
    expect(findFixConflict(ad, [open({ quote: "hidden fees" })], { field: "body", quote: "No hidden" })).toBeNull();
    expect(findFixConflict(ad, [open({ field: "fine_print", quote: "Rates", replacement: "" })], { field: "body", quote: "No hidden" })).toBeNull();
    expect(findFixConflict(ad, [open({ quote: "groceries", replacement: "food" })], { field: "body", quote: "No hidden" })).toBeNull();
    expect(findFixConflict(ad, [open({ quote: "removed text", quoteInPrevious: true, replacement: "x" })], { field: "body", quote: "No hidden" })).toBeNull();
  });
});

describe("overlayDraft: the reviewer's draft is drawn into the ad before it's saved", () => {
  const plain: RenderSegment[] = [{ kind: "equal", text: "No hidden fees. Earn", start: 0, problem: false }];
  const view = (segs: RenderSegment[]) => segs.map((s) => [s.kind, s.text, s.start, s.suggest ?? null]);

  it("highlights the selected text while the issue is being written", () => {
    expect(view(overlayDraft(plain, { start: 3, end: 9 }))).toEqual([
      ["equal", "No ", 0, null], ["equal", "hidden", 3, "selected"], ["equal", " fees. Earn", 9, null],
    ]);
  });

  it("shows a suggested edit as the old words struck through and the new words added after them", () => {
    expect(view(overlayDraft(plain, { start: 3, end: 9, replacement: "secret" }))).toEqual([
      ["equal", "No ", 0, null], ["equal", "hidden", 3, "removed"], ["equal", "secret", 9, "added"], ["equal", " fees. Earn", 9, null],
    ]);
  });

  it("shows a suggested removal with nothing added", () => {
    expect(view(overlayDraft(plain, { start: 3, end: 9, replacement: "" }))).toEqual([
      ["equal", "No ", 0, null], ["equal", "hidden", 3, "removed"], ["equal", " fees. Earn", 9, null],
    ]);
  });

  it("works across the submitter's changes and leaves their deletions alone", () => {
    const segs: RenderSegment[] = [
      { kind: "equal", text: "Rates from ", start: 0, problem: false },
      { kind: "delete", text: "7.99%", start: 11, problem: false },
      { kind: "insert", text: "8.99%", start: 11, problem: false },
      { kind: "equal", text: " APR.", start: 16, problem: false },
    ];
    expect(view(overlayDraft(segs, { start: 11, end: 20, replacement: "9% APR" }))).toEqual([
      ["equal", "Rates from ", 0, null], ["delete", "7.99%", 11, null], ["insert", "8.99%", 11, "removed"],
      ["equal", " APR", 16, "removed"], ["equal", "9% APR", 20, "added"], ["equal", ".", 20, null],
    ]);
  });

  it("keeps a pin on the last part of a split segment", () => {
    const segs: RenderSegment[] = [{ kind: "equal", text: "Guaranteed approval", start: 0, problem: true, refs: [1], pin: { n: 1, tone: "problem" } }];
    const out = overlayDraft(segs, { start: 0, end: 10 });
    expect(out.map((s) => [s.text, s.pin?.n ?? null, s.problem, s.refs])).toEqual([["Guaranteed", null, true, [1]], [" approval", 1, true, [1]]]);
  });
});
