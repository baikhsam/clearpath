import { describe, expect, it } from "vitest";
import { toCsv } from "../csv";

describe("toCsv", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(toCsv([["a,b", 'say "hi"', "line\nbreak"]])).toBe('"a,b","say ""hi""","line\nbreak"\r\n');
  });
  it("neutralizes cells Excel would run as formulas", () => {
    expect(toCsv([["=HYPERLINK(\"http://x\")", "+1", "-2", "@SUM(A1)", "\tx"]])).toBe(
      "\"'=HYPERLINK(\"\"http://x\"\")\",'+1,'-2,'@SUM(A1),'\tx\r\n",
    );
  });
  it("leaves ordinary values and numbers alone", () => {
    expect(toCsv([["Spring banner", 2, null]])).toBe("Spring banner,2,\r\n");
  });
});
