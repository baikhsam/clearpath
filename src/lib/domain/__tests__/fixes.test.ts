import { describe, expect, it } from "vitest";
import { applyFixes } from "../fixes";
import { checkRemovedDisclosures, runRuleChecks } from "../rule-checks";
import type { AdField, Finding } from "../types";

const f = (name: string, text: string): AdField => ({ name, label: name, text });
const issue = (p: Partial<Finding>): Finding => ({ ruleId: "x", source: "ai", severity: "must_fix", title: "t", explanation: "e", ...p });

describe("exact replacements from rule checks", () => {
  it("suggests the lowest offered APR for an APR ClearPath doesn't offer", () => {
    const [i] = runRuleChecks({ product: "personal_loan", fields: [f("h", "Rates as low as 6.99% APR.")] });
    expect(i).toMatchObject({ ruleId: "terms_apr_range", quote: "6.99% APR", replacement: "7.99% APR" });
  });
  it("suggests the correct payment", () => {
    const [i] = runRuleChecks({ product: "personal_loan", fields: [f("h", "Borrow $10,000 for $199/month for 60 months at 7.99% APR.")] });
    expect(i).toMatchObject({ ruleId: "payment_math", quote: "$199/month", replacement: "$203/month" });
  });
  it("offers to restore a removed disclosure", () => {
    const [i] = checkRemovedDisclosures([f("fine_print", "*Subject to credit approval.")], [f("fine_print", "")]);
    expect(i).toMatchObject({ quote: "*Subject to credit approval.", replacement: "*Subject to credit approval.", quoteInPrevious: true });
  });
});

describe("applyFixes", () => {
  it("replaces the quoted text in its field", () => {
    const out = applyFixes([f("h", "Fast cash. Guaranteed approval — apply today!")], [issue({ field: "h", quote: "Guaranteed approval —", replacement: "" })]);
    expect(out[0].text).toBe("Fast cash. apply today!");
  });
  it("puts a removed disclosure back at the end of its field", () => {
    const out = applyFixes([f("h", "Hi"), f("fine_print", "")], [issue({ field: "fine_print", quote: "*Subject to credit approval.", replacement: "*Subject to credit approval.", quoteInPrevious: true })]);
    expect(out[1].text).toBe("*Subject to credit approval.");
  });
  it("skips issues without an exact replacement and leaves other fields alone", () => {
    const fields = [f("h", "$203/month"), f("b", "Body")];
    expect(applyFixes(fields, [issue({ field: "h", quote: "$203/month" })])).toEqual(fields);
  });
  it("is deterministic, so a reviewer's approve-once-fixed can be checked by hash", () => {
    const fields = [f("h", "Rates as low as 6.99% APR. Guaranteed approval!")];
    const fixes = [issue({ field: "h", quote: "6.99% APR", replacement: "7.99% APR" }), issue({ field: "h", quote: "Guaranteed approval!", replacement: "Check your rate in 2 minutes." })];
    expect(applyFixes(fields, fixes)).toEqual(applyFixes(fields, fixes));
    expect(applyFixes(fields, fixes)[0].text).toBe("Rates as low as 7.99% APR. Check your rate in 2 minutes.");
  });
});

it("doesn't leave a space before punctuation after removing text", () => {
  const out = applyFixes([f("b", "No annual fee and instant approval for everyone! Earn 3%.")], [issue({ field: "b", quote: "and instant approval for everyone", replacement: "" })]);
  expect(out[0].text).toBe("No annual fee! Earn 3%.");
});
