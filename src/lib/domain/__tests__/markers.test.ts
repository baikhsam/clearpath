import { describe, expect, it } from "vitest";
import { diffFields } from "../diff";
import { buildMarkers } from "../markers";
import type { AdField, Finding } from "../types";

const f = (name: string, text: string): AdField => ({ name, label: name, text });
const issue = (p: Partial<Finding> & { ruleId: string }): Finding => ({ source: "ai", severity: "must_fix", title: p.ruleId, explanation: "e", ...p });

const v1 = [f("headline", "Borrow $10,000 for just $203/month. Apply today!"), f("fine_print", "*Subject to credit approval.")];
const v2 = [f("headline", "Borrow $10,000 for just $203/month for 60 months at 7.99% APR. Guaranteed approval — Apply today!"), f("fine_print", "")];
const fixedEarlier = [issue({ ruleId: "regz_closed_end_triggers", source: "rule", field: "headline", quote: "$203/month" })];
const open = [
  issue({ ruleId: "ftc_guarantee", field: "headline", quote: "Guaranteed approval" }),
  issue({ ruleId: "disclosure_removed", source: "rule", field: "fine_print", quote: "*Subject to credit approval.", quoteInPrevious: true }),
];

describe("buildMarkers on a resubmission", () => {
  const r = buildMarkers(diffFields(v1, v2), v2, open, fixedEarlier);

  it("numbers one marker per change, in reading order, with problems attached to the change they sit in", () => {
    expect(r.markers.map((m) => [m.n, m.tone, m.issues.map((i) => i.ruleId), m.fixes.map((i) => i.ruleId)])).toEqual([
      [1, "fixed", [], ["regz_closed_end_triggers"]],
      [2, "problem", ["ftc_guarantee"], []],
      [3, "problem", ["disclosure_removed"], []],
    ]);
  });

  it("underlines the problem text and puts each pin after its change", () => {
    const head = r.fields[0].segments;
    expect(head.filter((s) => s.problem).map((s) => s.text)).toEqual(["Guaranteed approval"]);
    expect(head.filter((s) => s.pin).map((s) => [s.text, s.pin!.n])).toEqual([["for 60 months at 7.99% APR", 1], ["—", 2]]);
    expect(r.fields[1].segments).toEqual([{ kind: "delete", text: "*Subject to credit approval.", start: 0, problem: false, refs: [3], pin: { n: 3, tone: "problem" } }]);
  });

  it("gives every segment its position in the current text, so a selection can be mapped back to it", () => {
    for (const [i, field] of r.fields.entries()) {
      for (const s of field.segments) {
        if (s.kind !== "delete") expect(v2[i].text.slice(s.start, s.start + s.text.length)).toBe(s.text);
      }
    }
  });

  it("places a deletion at the position it was removed from", () => {
    const a = [f("h", "Rates from 7.99% APR.")];
    const b = [f("h", "Rates from 8.99% APR.")];
    const segs = buildMarkers(diffFields(a, b), b, [], []).fields[0].segments;
    expect(segs.filter((s) => s.kind !== "equal").map((s) => [s.kind, s.text, s.start])).toEqual([["delete", "7.99%", 11], ["insert", "8.99%", 11]]);
  });

  it("tags marked text with its item number, so the ad and the list can point at each other", () => {
    const refs = r.fields[0].segments.filter((s) => s.refs).map((s) => [s.text, s.refs]);
    expect(refs).toEqual([
      ["for 60 months at 7.99% APR", [1]],
      ["Guaranteed approval", [2]],
      ["—", [2]],
    ]);
  });
});

describe("buildMarkers on a first version", () => {
  it("gives each problem its own pin where its quote is", () => {
    const fields = [f("h", "Guaranteed approval for everyone. Rates from 7.99% APR.")];
    const r = buildMarkers(diffFields(null, fields), fields, [issue({ ruleId: "ftc_guarantee", field: "h", quote: "Guaranteed approval" })], []);
    expect(r.markers).toHaveLength(1);
    expect(r.fields[0].segments).toEqual([
      { kind: "equal", text: "Guaranteed approval", start: 0, problem: true, refs: [1], pin: { n: 1, tone: "problem" } },
      { kind: "equal", text: " for everyone. Rates from 7.99% APR.", start: 19, problem: false },
    ]);
  });

  it("lists problems whose quote can't be placed, without a pin in the ad", () => {
    const fields = [f("h", "Hello")];
    const r = buildMarkers(diffFields(null, fields), fields, [issue({ ruleId: "product_mismatch" })], []);
    expect(r.markers.map((m) => [m.n, m.issues.length])).toEqual([[1, 1]]);
    expect(r.fields[0].segments.some((s) => s.pin)).toBe(false);
  });
});

it("gives a problem in unchanged text its own pin", () => {
  const a = [f("h", "No hidden fees. Rates from 7.99% APR.")];
  const b = [f("h", "No hidden fees. Rates from 8.99% APR.")];
  const r = buildMarkers(diffFields(a, b), b, [issue({ ruleId: "ftc_hidden_fees", field: "h", quote: "No hidden fees." })], []);
  expect(r.markers.map((m) => [m.n, m.tone, m.change ? "change" : "issue"])).toEqual([[1, "problem", "issue"], [2, "change", "change"]]);
});

it("credits each fix to the change that actually fixed it", () => {
  const a = [f("body", "No annual fee and instant approval for everyone! Earn 3% cash back on everything."), f("fine_print", "")];
  const b = [f("body", "No annual fee! Earn 3% cash back on up to $1,500 in purchases each quarter, then 1%."), f("fine_print", "Purchase APR: 21.24%–29.99% variable.")];
  const fixed = [
    issue({ ruleId: "regz_open_end_triggers", source: "rule", field: "body", quote: "No annual fee" }),
    issue({ ruleId: "ftc_guarantee", field: "body", quote: "and instant approval for everyone" }),
    issue({ ruleId: "misleading_other", field: "body", quote: "3% cash back on everything" }),
  ];
  const r = buildMarkers(diffFields(a, b), b, [], fixed);
  expect(r.markers.map((m) => [m.n, m.tone, m.fixes.map((i) => i.ruleId)])).toEqual([
    [1, "fixed", ["ftc_guarantee"]],
    [2, "fixed", ["misleading_other"]],
    [3, "fixed", ["regz_open_end_triggers"]],
  ]);
});
