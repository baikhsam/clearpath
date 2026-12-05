import { describe, expect, it } from "vitest";
import { runRuleChecks, checkRemovedDisclosures } from "../rule-checks";
import type { AdField, Product } from "../types";

const ad = (text: string, product: Product = "personal_loan"): { product: Product; fields: AdField[] } => ({
  product,
  fields: [{ name: "headline", label: "Headline", text }],
});
const ids = (text: string, product?: Product) => runRuleChecks(ad(text, product)).map((i) => i.ruleId).sort();

describe("closed-end trigger terms (Reg Z 1026.24(d))", () => {
  it("flags a payment amount without APR and repayment terms", () => {
    const found = runRuleChecks(ad("Borrow $10,000 for just $203/month. Apply today!"));
    const trig = found.find((i) => i.ruleId === "regz_closed_end_triggers");
    expect(trig).toMatchObject({ severity: "must_fix", source: "rule", quote: "$203/month" });
  });

  it("passes when APR and repayment term are both stated", () => {
    expect(ids("Borrow $10,000 for just $203/month for 60 months at 7.99% APR.")).toEqual([]);
  });

  it("does not treat CFPB's non-trigger examples as triggers", () => {
    expect(ids("Take years to repay.")).toEqual([]);
    expect(ids("Monthly payments to suit your needs.")).toEqual([]);
  });
});

describe("rates must be stated as an APR (Reg Z 1026.24(c))", () => {
  it("flags a percentage rate without APR", () => {
    expect(ids("Personal loan rates from 8.99%. Apply now.")).toContain("regz_rate_as_apr");
  });
  it("accepts 'annual percentage rate' spelled out", () => {
    expect(ids("Rates from 8.99% annual percentage rate.")).not.toContain("regz_rate_as_apr");
  });
});

describe("offered terms", () => {
  it("flags an APR below what ClearPath offers", () => {
    const found = runRuleChecks(ad("Rates as low as 6.99% APR."));
    expect(found.find((i) => i.ruleId === "terms_apr_range")).toMatchObject({ severity: "must_fix", quote: "6.99% APR" });
  });
  it("accepts an APR inside the offered range", () => {
    expect(ids("Rates as low as 7.99% APR.")).not.toContain("terms_apr_range");
  });
});

describe("payment math", () => {
  it("accepts a payment that matches amount, APR and term", () => {
    expect(ids("Borrow $10,000 for just $203/month for 60 months at 7.99% APR.")).not.toContain("payment_math");
  });
  it("flags a payment that doesn't add up", () => {
    const found = runRuleChecks(ad("Borrow $10,000 for just $199/month for 60 months at 7.99% APR."));
    const m = found.find((i) => i.ruleId === "payment_math");
    expect(m?.severity).toBe("must_fix");
    expect(m?.explanation).toContain("$202.72");
  });
});

describe("open-end trigger terms (Reg Z 1026.16(b))", () => {
  it("flags 'no annual fee' on a credit card without the APR", () => {
    expect(ids("Get 3% cash back. No annual fee.", "credit_card")).toContain("regz_open_end_triggers");
  });
  it("passes when the purchase APR is stated", () => {
    expect(ids("Get 3% cash back. No annual fee. Purchase APR: 21.24%–29.99% variable.", "credit_card")).toEqual([]);
  });
});

describe("removed disclosures", () => {
  it("flags a disclosure that was in the previous version", () => {
    const prev: AdField[] = [{ name: "fine_print", label: "Fine print", text: "*Subject to credit approval." }];
    const next: AdField[] = [{ name: "fine_print", label: "Fine print", text: "" }];
    const found = checkRemovedDisclosures(prev, next);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ ruleId: "disclosure_removed", severity: "must_fix", quote: "*Subject to credit approval." });
  });
  it("is quiet when the disclosure stays", () => {
    const v: AdField[] = [{ name: "fine_print", label: "Fine print", text: "*Subject to credit approval." }];
    expect(checkRemovedDisclosures(v, v)).toEqual([]);
  });
});

describe("percentages that aren't interest rates", () => {
  const ids = (text: string, product: "personal_loan" | "credit_card" = "personal_loan") =>
    runRuleChecks({ product, fields: [{ name: "body", label: "Body", text }] }).map((f) => f.ruleId);

  it("ignores fee percentages", () => {
    expect(ids("APR 7.99%–35.99%, terms 24–72 months. Origination fee of 0%–8% may apply.")).toEqual([]);
  });
  it("accepts a rate range labeled APR at the end", () => {
    expect(ids("Rates from 7.99% to 35.99% APR. Subject to credit approval.")).toEqual([]);
  });
  it("ignores cash back percentages", () => {
    expect(ids("Earn 3% cash back on up to $1,500 in purchases each quarter, then 1%. No annual fee. Purchase APR: 21.24%–29.99% variable.", "credit_card")).toEqual([]);
  });
  it("still flags a rate that isn't labeled as an APR", () => {
    expect(ids("Low rates starting at 9.5% for qualified borrowers.")).toContain("regz_rate_as_apr");
  });
});
