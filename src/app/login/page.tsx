import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { safeNext } from "@/lib/auth";
import { signIn } from "./actions";

export const metadata = { title: "Sign in · ClearPath Review" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="page login">
      <section className="panel login-card">
        <h1>Sign in</h1>
        <p className="muted">This demo is password protected. The username and password came with the link.</p>
        <Suspense fallback={<LoginForm next="/" failed={false} />}>
          <LoginFields searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function LoginFields({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const sp = await searchParams;
  return <LoginForm next={safeNext(sp.next)} failed={sp.error === "1"} />;
}

function LoginForm({ next, failed }: { next: string; failed: boolean }) {
  return (
    <form action={signIn}>
      {failed && <p role="alert" className="login-err">That username and password don&apos;t match. Try again.</p>}
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="login-user">Username</label>
        <Input id="login-user" name="user" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus className="h-10 border-[var(--input)] bg-card" />
      </div>
      <div className="field">
        <label htmlFor="login-password">Password</label>
        <Input id="login-password" name="password" type="password" autoComplete="current-password" required className="h-10 border-[var(--input)] bg-card" />
      </div>
      <Button size="lg" type="submit" className="w-full">Sign in</Button>
    </form>
  );
}
