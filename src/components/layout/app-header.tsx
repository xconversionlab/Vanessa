import Link from "next/link";
import { Search } from "lucide-react";
import { UserMenu } from "@/components/layout/user-menu";

export function AppHeader({
  userEmail,
  fullName,
}: {
  userEmail: string;
  fullName: string | null;
}) {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-background px-4 md:px-6">
      <Link
        href="/search"
        className="flex h-9 w-full max-w-sm items-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-sm text-text-secondary hover:border-accent-primary/50"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        Search companies, contacts, promises…
        <kbd className="ml-auto hidden rounded border border-border px-1.5 py-0.5 text-xs sm:block">
          ⌘K
        </kbd>
      </Link>

      <UserMenu userEmail={userEmail} fullName={fullName} />
    </header>
  );
}
