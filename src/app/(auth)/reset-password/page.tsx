import Link from "next/link";
import { updatePassword } from "@/actions/auth";
import { AuthPanel, fieldClass, submitClass } from "@/components/auth/auth-panel";
import { requireAuthenticatedUser } from "@/lib/auth/require-user";

export const dynamic = "force-dynamic";

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [{ status }, auth] = await Promise.all([searchParams, requireAuthenticatedUser()]);
  return <AuthPanel title="Choose a new password." subtitle="Use a unique password with at least 10 characters." status={status === "invalid" ? "Passwords must match and contain at least 10 characters." : status === "error" ? "The password was not updated. Please try again." : undefined}>
    {auth ? <form action={updatePassword} className="space-y-4">
      <label className="block text-sm font-medium">New password<input className={fieldClass} type="password" name="password" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
      <label className="block text-sm font-medium">Confirm password<input className={fieldClass} type="password" name="confirmPassword" autoComplete="new-password" required minLength={10} maxLength={128}/></label>
      <button className={submitClass}>Update password</button>
    </form> : <Link className="text-sm font-medium text-accent-primary" href="/forgot-password">Request a fresh reset link</Link>}
  </AuthPanel>;
}
