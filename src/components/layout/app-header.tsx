import Link from "next/link";
import { LogOut, Search, Sparkles } from "lucide-react";
import { signOut } from "@/actions/auth";

export function AppHeader({ name, privateMode }: { name: string; privateMode: boolean }) {
  const initial = name === "Sales professional" ? "V" : name.trim().slice(0, 1).toUpperCase();
  return (
    <header className="flex h-[72px] shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 md:px-7">
      <Link href="/dashboard" className="shrink-0 rounded-xl bg-accent-primary p-2 text-white md:hidden" aria-label="Vanessa dashboard"><Sparkles size={20}/></Link>
      <Link href="/search" className="flex h-10 min-w-0 max-w-md flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 text-sm text-text-secondary hover:border-accent-primary">
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">Search your workspace</span>
        <kbd className="ml-auto hidden rounded border border-border px-1.5 py-0.5 text-xs sm:block">Ctrl / ⌘ K</kbd>
      </Link>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <span className="hidden max-w-[150px] truncate text-sm font-semibold sm:inline">{name === "Sales professional" ? "Your workspace" : name}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E9E2F7] text-sm font-bold text-accent-primary" aria-hidden="true">{initial}</span>
        {!privateMode && <form action={signOut}><button type="submit" aria-label="Sign out" title="Sign out" className="rounded-xl border border-border p-2 text-text-secondary hover:text-accent-primary"><LogOut size={17}/></button></form>}
      </div>
    </header>
  );
}
