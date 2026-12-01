import { requireAuthenticatedUser } from "@/lib/auth/require-user";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppHeader } from "@/components/layout/app-header";
import { MobileNav } from "@/components/layout/mobile-nav";
import { CommandPalette } from "@/components/search/command-palette";

/**
 * Shell for every CRM route. Verifies the server-side single-owner
 * Supabase session so RLS (`auth.uid() = user_id`) stays enforced on every
 * query while opening directly to the workspace without a login screen.
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await requireAuthenticatedUser();

  if (!auth) {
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
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <AppHeader />
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>
      </div>
      <MobileNav />
      <CommandPalette />
    </div>
  );
}
