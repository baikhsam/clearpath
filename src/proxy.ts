import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, gateCredentials, safeEqual, sessionToken } from "@/lib/auth";

/** Sends visitors without a valid session to the login page. Off when no demo login is configured. */
export async function proxy(req: NextRequest) {
  const creds = gateCredentials();
  if (!creds || req.nextUrl.pathname === "/login") return NextResponse.next();

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  if (cookie && safeEqual(cookie, await sessionToken(creds.user, creds.password))) return NextResponse.next();

  // Server actions and other non-page requests get a plain refusal rather than a redirect.
  if (req.method !== "GET" && req.method !== "HEAD") return new NextResponse("Sign in required", { status: 401 });
  const login = new URL("/login", req.url);
  const next = req.nextUrl.pathname + req.nextUrl.search;
  if (next !== "/") login.searchParams.set("next", next);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/health).*)"],
};
