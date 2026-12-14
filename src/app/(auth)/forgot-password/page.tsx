import Link from "next/link";
import { requestPasswordReset } from "@/actions/auth";
import { AuthPanel, fieldClass, submitClass } from "@/components/auth/auth-panel";

export const dynamic = "force-dynamic";
const messages: Record<string, string> = {
  sent: "If an account exists and reset email is configured, a reset link will arrive. Open it in this browser.",
  invalid: "Please enter a valid account email.",
  expired: "Request a fresh password reset link.",
  unavailable: "Password reset is temporarily unavailable. Contact your administrator.",
};

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return <AuthPanel title="Reset your password." subtitle="Enter the email associated with your workspace." status={status ? messages[status] : undefined}>
    <form action={requestPasswordReset} className="space-y-4">
      <label className="block text-sm font-medium">Email<input className={fieldClass} type="email" name="email" autoComplete="email" required maxLength={254}/></label>
      <button className={submitClass}>Send reset link</button>
    </form>
    <Link className="mt-5 inline-block text-sm font-medium text-accent-primary" href="/login">Back to sign in</Link>
  </AuthPanel>;
}
