"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_DAYS, gateCredentials, safeEqual, safeNext, sessionToken } from "@/lib/auth";

export async function signIn(form: FormData) {
  const next = safeNext(form.get("next"));
  const creds = gateCredentials();
  if (!creds) redirect(next);

  const user = String(form.get("user") ?? "").trim();
  const password = String(form.get("password") ?? "");
  // Check both fields every time, so a wrong username takes as long as a wrong password.
  const userOk = safeEqual(user, creds.user);
  const passwordOk = safeEqual(password, creds.password);
  if (!(userOk && passwordOk)) redirect(`/login?error=1${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`);

  (await cookies()).set(SESSION_COOKIE, await sessionToken(creds.user, creds.password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  redirect(next);
}
