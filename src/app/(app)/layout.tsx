import { redirect } from "next/navigation";
import { isPrivateOwnerMode } from "@/lib/auth/mode";
import { getWorkspaceOwnerName, requireAuthenticatedUser } from "@/lib/auth/require-user";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { CommandPalette } from "@/components/search/command-palette";

export const dynamic = "force-dynamic";

/**
 * Shell for every CRM route. Verifies the server-side Supabase session before rendering any CRM data.
 * Individual-account mode requires real sign-in; protected private mode
 * preserves the previous direct-to-dashboard experience.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuthenticatedUser();

  const privateMode = isPrivateOwnerMode();
  if (!auth) {
    if (!privateMode) redirect("/login");
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
        <div className="w-full max-w-md rounded-[12px] border border-border bg-surface p-6 text-center shadow-lg">
          <h1 className="text-lg font-bold text-text-primary">
            Supabase configuration required
          </h1>
          <p className="mt-2 text-sm text-text-secondary">
            Vanessa could not establish your single-owner workspace session. Check
            that <code className="font-mono text-xs text-text-primary">NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
            <code className="font-mono text-xs text-text-primary">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, and{" "}
            <code className="font-mono text-xs text-text-primary">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
            are set in your server environment.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-background">
      <AppSidebar />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader name={getWorkspaceOwnerName(auth.user)} privateMode={privateMode} />
        <main className="min-w-0 flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>
      </div>
      <MobileNav />
      <CommandPalette />
    </div>
  );
}
