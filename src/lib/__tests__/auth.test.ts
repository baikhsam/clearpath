import { afterEach, describe, expect, it, vi } from "vitest";
import { gateCredentials, safeEqual, safeNext, sessionToken } from "@/lib/auth";

afterEach(() => vi.unstubAllEnvs());

describe("demo login gate", () => {
  it("is off unless both username and password are set", () => {
    vi.stubEnv("DEMO_USER", "");
    vi.stubEnv("DEMO_PASSWORD", "secret");
    expect(gateCredentials()).toBeNull();
    vi.stubEnv("DEMO_USER", "reviewer");
    expect(gateCredentials()).toEqual({ user: "reviewer", password: "secret" });
  });

  it("signs the session with the password, so a new password signs everyone out", async () => {
    const a = await sessionToken("reviewer", "one");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await sessionToken("reviewer", "one")).toBe(a);
    expect(await sessionToken("reviewer", "two")).not.toBe(a);
  });

  it("compares strings exactly, including length", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeEqual("", "")).toBe(true);
  });

  it("only returns to same-site paths after signing in", () => {
    expect(safeNext("/review/2?view=clean")).toBe("/review/2?view=clean");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
});
