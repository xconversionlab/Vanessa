import type { Metadata } from "next";
import Link from "next/link";
import { createWorkspace } from "@/actions/auth";
import { AuthPanel, fieldClass, submitClass } from "@/components/auth/auth-panel";
import { isSignupEnabled } from "@/lib/auth/mode";

export const metadata: Metadata = { title: "Create a workspace — Vanessa" };
export const dynamic = "force-dynamic";

const messages: Record<string, string> = {
  invalid: "Enter a valid name, email and a password of at least 10 characters.",
  error: "Registration could not be completed. Check your details and try again.",
  unavailable: "Registration is temporarily unavailable. Please contact your administrator.",
  closed: "Self-service registration is currently closed.",
};

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const enabled = isSignupEnabled();
  return (
    <AuthPanel title="Make sales more human." subtitle={enabled ? "Create your individual workspace. No payment is collected." : "Early access is invitation-only. Contact your workspace administrator for an account."} status={status ? messages[status] : undefined}>
      {enabled && <form action={createWorkspace} className="space-y-4">
        <label className="block text-sm font-medium">Full name<input className={fieldClass} name="name" autoComplete="name" required maxLength={100}/></label>
        <label className="block text-sm font-medium">Email<input className={fieldClass} type="email" name="email" autoComplete="email" required maxLength={254}/></label>
        <label className="block text-sm font-medium">Password<input className={fieldClass} type="password" name="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
        <button className={submitClass}>Create my workspace</button>
      </form>}
      <Link href="/login" className="mt-5 inline-block text-sm font-medium text-accent-primary">Already have an account? Sign in</Link>
    </AuthPanel>
  );
}
