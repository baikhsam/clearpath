import { describe, expect, it } from "vitest";
import { diffFields, listChanges, similarity } from "../diff";
import type { AdField } from "../types";

const f = (name: string, text: string, label = name): AdField => ({ name, label, text });

describe("diffFields", () => {
  it("finds no changes when nothing changed", () => {
    const v = [f("headline", "Borrow $10,000 today.")];
    expect(listChanges(diffFields(v, v))).toEqual([]);
  });

  it("marks an insertion without a leading space inside the mark", () => {
    const v1 = [f("headline", "Borrow $10,000 for just $203/month. Apply today!")];
    const v2 = [f("headline", "Borrow $10,000 for just $203/month for 60 months at 7.99% APR. Apply today!")];
    const changes = listChanges(diffFields(v1, v2));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ id: 1, field: "headline", inserted: "for 60 months at 7.99% APR", deleted: "" });
  });

  it("treats a replaced word as one change", () => {
    const v1 = [f("headline", "Rates from 7.99% APR.")];
    const v2 = [f("headline", "Rates from 6.99% APR.")];
    const changes = listChanges(diffFields(v1, v2));
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ inserted: "6.99%", deleted: "7.99%" });
  });

  it("numbers changes in reading order across fields, including deleted text", () => {
    const v1 = [f("headline", "Borrow $10,000 for $203/month."), f("fine_print", "*Subject to credit approval.")];
    const v2 = [f("headline", "Borrow $10,000 for $203/month for 60 months. Guaranteed approval!"), f("fine_print", "")];
    const changes = listChanges(diffFields(v1, v2));
    // Two separate insertions in the headline, then the deleted fine print.
    expect(changes.map((c) => [c.id, c.field, c.inserted, c.deleted])).toEqual([
      [1, "headline", "for 60 months", ""],
      [2, "headline", "Guaranteed approval!", ""],
      [3, "fine_print", "", "*Subject to credit approval."],
    ]);
  });

  it("handles a field that only exists in the new version", () => {
    const v1 = [f("headline", "Hi")];
    const v2 = [f("headline", "Hi"), f("fine_print", "Terms apply.")];
    const changes = listChanges(diffFields(v1, v2));
    expect(changes).toEqual([expect.objectContaining({ field: "fine_print", inserted: "Terms apply." })]);
  });

  it("shows a brand-new ad as unchanged text with no changes", () => {
    const d = diffFields(null, [f("headline", "New ad")]);
    expect(listChanges(d)).toEqual([]);
    expect(d[0].segments).toEqual([{ kind: "equal", text: "New ad" }]);
  });
});

describe("similarity", () => {
  it("is 1 for identical text and lower for edits", () => {
    const a = [f("headline", "Borrow $10,000 for just $203/month for 60 months at 7.99% APR.")];
    const b = [f("headline", "Borrow $10,000 for just $203/month for 60 months at 6.99% APR.")];
    expect(similarity(a, a)).toBe(1);
    expect(similarity(a, b)).toBeGreaterThan(0.9);
    expect(similarity(a, b)).toBeLessThan(1);
  });
});

describe("rate ranges", () => {
  it("marks only the changed end of a range", () => {
    const changes = listChanges(diffFields([f("h", "APR 7.99%–35.99%, terms 24–72 months.")], [f("h", "APR 6.99%–35.99%, terms 24–72 months.")]));
    expect(changes).toEqual([expect.objectContaining({ deleted: "7.99%", inserted: "6.99%" })]);
  });
});
