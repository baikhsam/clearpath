/**
 * Demo password gate. One shared login set in DEMO_USER and DEMO_PASSWORD.
 * With either unset (local dev, tests) the gate is off.
 */
export const SESSION_COOKIE = "cp_session";
export const SESSION_DAYS = 30;

export function gateCredentials(): { user: string; password: string } | null {
  const user = process.env.DEMO_USER;
  const password = process.env.DEMO_PASSWORD;
  return user && password ? { user, password } : null;
}

/** The cookie value: an HMAC of the username keyed by the password, so changing the password signs everyone out. */
export async function sessionToken(user: string, password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`clearpath-demo:${user}`));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares in time that doesn't depend on where the strings differ. */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Only same-site paths, so the login page can't be used to redirect elsewhere. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/";
}
