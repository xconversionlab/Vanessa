import type { Metadata } from "next";
import Link from "next/link";
import { signIn } from "@/actions/auth";
import { AuthPanel, fieldClass, submitClass } from "@/components/auth/auth-panel";
import { isSignupEnabled } from "@/lib/auth/mode";

export const metadata: Metadata = { title: "Sign in — Vanessa" };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  invalid: "The email or password is incorrect.",
  confirm: "Confirm your email before signing in.",
  sent: "Check your email for a confirmation link, then sign in.",
  unavailable: "Sign-in is temporarily unavailable. Please try again or contact your workspace administrator.",
  expired: "That link has expired or cannot be used. Please sign in or request a new link.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return (
    <AuthPanel title="Welcome back." subtitle="Sign in to your own sales workspace." status={status ? messages[status] : undefined}>
      <form action={signIn} className="space-y-4">
        <label className="block text-sm font-medium">Email<input className={fieldClass} type="email" autoComplete="email" name="email" required maxLength={254}/></label>
        <label className="block text-sm font-medium">Password<input className={fieldClass} type="password" autoComplete="current-password" name="password" required maxLength={128}/></label>
        <button className={submitClass}>Sign in</button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm font-medium text-accent-primary">
        {isSignupEnabled() && <Link href="/signup">Create a workspace</Link>}
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
    </AuthPanel>
  );
}
