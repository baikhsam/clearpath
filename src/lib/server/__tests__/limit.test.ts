import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { withHourlyLimit, type AiChecker } from "../checks";

const ok: AiChecker = async () => ({ status: "done", findings: [], dropped: 0, model: "m" });
const ad = { product: "personal_loan" as const, channel: "email" as const, fields: [] };

describe("withHourlyLimit", () => {
  it("runs the AI check under the limit", async () => {
    const r = await withHourlyLimit(ok, 40, async () => 39)(ad, { submitterKind: "marketing" });
    expect(r.status).toBe("done");
  });
  it("skips the AI check at the limit and says why", async () => {
    const spy = vi.fn(ok);
    const r = await withHourlyLimit(spy, 40, async () => 40)(ad, { submitterKind: "marketing" });
    expect(spy).not.toHaveBeenCalled();
    expect(r).toMatchObject({ status: "failed", error: expect.stringMatching(/hourly limit/) });
  });
});
