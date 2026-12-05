import { describe, expect, it } from "vitest";
import { isProblem } from "../types";
import { sentBackText, toFixText } from "../wording";

const of = (...s: ("must_fix" | "should_fix" | "note")[]) => s.map((severity) => ({ severity }));

describe("counting issues to fix", () => {
  it("leaves notes out of problems", () => {
    expect(of("must_fix", "should_fix", "note").filter(isProblem)).toHaveLength(2);
  });
  it("tells the submitter what to fix, with notes listed separately", () => {
    expect(sentBackText(of("must_fix"))).toBe("Sent back with 1 thing to fix.");
    expect(sentBackText(of("must_fix", "should_fix", "note"))).toBe("Sent back with 2 things to fix and 1 note.");
    expect(sentBackText(of("note", "note"))).toBe("Sent back with 2 notes.");
  });
  it("never says zero things to fix", () => {
    expect(toFixText(0, 1, "issue")).toBe("1 note");
    expect(toFixText(2, 0, "issue")).toBe("2 issues to fix");
    expect(toFixText(0, 0, "thing")).toBe("nothing to fix");
  });
});
