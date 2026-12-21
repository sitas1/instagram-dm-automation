import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ADMIN_SESSION_COOKIE,
  safeNextPath,
  verifyAdminSessionCookieValue,
} from "@/src/lib/admin-session";
import { login } from "./actions";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to the 1Nort DM Automation dashboard.",
};

export const dynamic = "force-dynamic";

type LoginPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next);
  const cookieStore = await cookies();
  const session = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;

  if (await verifyAdminSessionCookieValue(session)) {
    redirect(next);
  }

  const errorMessage =
    params.error === "invalid"
      ? "Invalid username or password. Please try again."
      : params.error === "unavailable"
        ? "Sign-in is temporarily unavailable. Please try again later."
        : null;

  return (
    <main lang="en" className="flex flex-1 items-center justify-center px-4 py-12">
      <section className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-primary">
            <Send className="size-5 text-primary-foreground" strokeWidth={2} />
          </span>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            1Nort DM Automation
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter your credentials to access the dashboard.
          </p>
        </div>

        {errorMessage ? (
          <p
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
          >
            {errorMessage}
          </p>
        ) : null}

        <form action={login} className="flex flex-col gap-5">
          <input type="hidden" name="next" value={next} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              autoFocus
              className="h-10"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="h-10"
            />
          </div>
          <Button type="submit" size="lg" className="h-10 w-full">
            Sign in
          </Button>
        </form>
      </section>
    </main>
  );
}
