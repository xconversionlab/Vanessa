import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Branded 404 for every authenticated route (Next.js App Router
 * convention) — replaces the framework default. Dynamic pages already
 * call notFound() explicitly on missing records (companies, contacts,
 * etc.); this is what renders when they do. */
export default function AppNotFound() {
  return (
    <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <SearchX className="h-8 w-8 text-text-secondary" aria-hidden="true" />
      <p className="text-sm font-medium text-text-primary">Not found.</p>
      <p className="max-w-sm text-sm text-text-secondary">
        This page or record doesn&apos;t exist, or you don&apos;t have access to it.
      </p>
      <Link href="/dashboard">
        <Button size="sm">Back to dashboard</Button>
      </Link>
    </div>
  );
}
